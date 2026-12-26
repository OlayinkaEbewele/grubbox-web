"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { SelectField } from "@/components/ui/Field";
import { CardIcon, CheckIcon, DocumentIcon } from "@/components/icons";
import { KYC_DOCUMENTS, usePartnerKyc, type KycDocument } from "@/lib/partner";
import { cn } from "@/lib/cn";

const STEP_COUNT = 3;

const BANKS = [
  "Access Bank",
  "First Bank",
  "GTBank",
  "Kuda",
  "Moniepoint",
  "OPay",
  "Stanbic IBTC",
  "UBA",
  "Wema Bank",
  "Zenith Bank",
];

interface OnboardingDialogProps {
  open: boolean;
  accountId: string | null;
  restaurantName: string;
  /** "Do this later", Escape, or a backdrop click. Progress is kept. */
  onDismiss: () => void;
  /** Closes the dialog after setup, optionally heading to the menu. */
  onFinish: (next: "dashboard" | "menu") => void;
}

/**
 * Verification for a new restaurant: business documents, then where the
 * money goes. Every answer is saved as it's given, so closing halfway and
 * coming back opens on the first step still to do.
 */
export function OnboardingDialog({
  open,
  accountId,
  restaurantName,
  onDismiss,
  onFinish,
}: OnboardingDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const kyc = usePartnerKyc(accountId);
  const [step, setStep] = useState(0);

  // showModal() gives focus trapping, inertness of the page behind, and Escape
  // handling — all of which a div-based modal has to reimplement badly.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
      setStep(!kyc.documentsDone ? 0 : !kyc.payoutDone ? 1 : 2);
    } else if (!open && dialog.open) {
      dialog.close();
    }
    // Only on open/close: re-running on every saved answer would jump steps.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      onCancel={(event) => {
        event.preventDefault();
        onDismiss();
      }}
      onClick={(event) => {
        // A click that lands on the dialog element itself is the backdrop —
        // the panel inside stops its own clicks from reaching here.
        if (event.target === dialogRef.current) onDismiss();
      }}
      aria-labelledby="onboarding-title"
      className={cn(
        "bg-surface border-hairline text-fg m-auto w-[calc(100%-2rem)] max-w-[480px] rounded-[28px] border-2 p-7 sm:p-9",
        "backdrop:bg-black/60",
        // Modals scale from centre — they aren't anchored to a trigger.
        "opacity-0 transition-[opacity,transform,overlay,display] duration-250 ease-[var(--ease-out-strong)]",
        "transition-discrete scale-95 open:scale-100 open:opacity-100",
        "starting:open:scale-95 starting:open:opacity-0",
      )}
    >
      <ol className="mb-6 flex items-center gap-2" aria-label="Setup progress">
        {Array.from({ length: STEP_COUNT }, (_, index) => (
          <li
            key={index}
            aria-current={index === step ? "step" : undefined}
            className={cn(
              "h-1.25 flex-1 rounded-full transition-colors duration-300",
              index <= step ? "bg-primary" : "bg-white/10",
            )}
          />
        ))}
      </ol>

      {step === 0 && (
        <DocumentsStep
          documents={kyc.kyc.documents}
          onPick={kyc.setDocument}
          done={kyc.documentsDone}
          onDismiss={onDismiss}
          onNext={() => setStep(1)}
        />
      )}

      {step === 1 && (
        <PayoutStep
          initial={kyc.kyc.payout}
          onBack={() => setStep(0)}
          onDismiss={onDismiss}
          onSave={(payout) => {
            kyc.setPayout(payout);
            setStep(2);
          }}
        />
      )}

      {step === 2 && (
        <div className="text-center">
          <span className="text-success pop-in mx-auto mb-5 flex size-16 items-center justify-center rounded-full bg-[rgba(74,222,128,0.15)]">
            <CheckIcon size={30} />
          </span>
          <h2 id="onboarding-title" className="font-display mb-2 text-2xl">
            {restaurantName} is verified
          </h2>
          <p className="text-fg-subtle text-sm leading-relaxed">
            Add your dishes, then switch your kitchen to Open when you&rsquo;re
            ready for orders.
          </p>
          <div className="mt-7 flex flex-col gap-2.5 sm:flex-row">
            <Button
              variant="outline"
              className="flex-1"
              onClick={() => {
                kyc.complete();
                onFinish("dashboard");
              }}
            >
              Go to dashboard
            </Button>
            <Button
              className="flex-1"
              onClick={() => {
                kyc.complete();
                onFinish("menu");
              }}
            >
              Add your dishes
            </Button>
          </div>
        </div>
      )}
    </dialog>
  );
}

function DocumentsStep({
  documents,
  onPick,
  done,
  onDismiss,
  onNext,
}: {
  documents: Partial<Record<KycDocument, string>>;
  onPick: (slug: KycDocument, fileName: string) => void;
  done: boolean;
  onDismiss: () => void;
  onNext: () => void;
}) {
  const remaining = KYC_DOCUMENTS.filter((doc) => !documents[doc.slug]).length;

  return (
    <div>
      <span className="text-primary mb-5 flex size-13 items-center justify-center rounded-[14px] bg-[rgba(201,163,255,0.15)]">
        <DocumentIcon />
      </span>
      <h2 id="onboarding-title" className="font-display mb-2 text-2xl">
        Verify your business
      </h2>
      <p className="text-fg-subtle mb-6 text-sm leading-relaxed">
        A photo or PDF of each. They stay private and are only used to confirm
        your restaurant is who it says it is.
      </p>
      <ul className="flex flex-col gap-3">
        {KYC_DOCUMENTS.map((doc) => (
          <DocumentRow
            key={doc.slug}
            label={doc.label}
            fileName={documents[doc.slug]}
            onPick={(name) => onPick(doc.slug, name)}
          />
        ))}
      </ul>

      <StepActions
        onDismiss={onDismiss}
        primary={
          <Button onClick={onNext} disabled={!done} className="flex-1">
            {done ? "Continue" : `${remaining} to add`}
          </Button>
        }
      />
    </div>
  );
}

function DocumentRow({
  label,
  fileName,
  onPick,
}: {
  label: string;
  fileName?: string;
  onPick: (name: string) => void;
}) {
  const inputId = useId();

  return (
    <li
      className={cn(
        "flex items-center justify-between gap-3 rounded-[14px] border-2 p-4",
        fileName
          ? "border-[rgba(74,222,128,0.35)] bg-[rgba(74,222,128,0.08)]"
          : "bg-surface-3 border-dashed border-white/15",
      )}
    >
      <span className="min-w-0">
        <span className="block text-[13.5px] font-bold">{label}</span>
        {fileName && (
          <span className="text-success mt-0.5 flex items-center gap-1.5 text-[12px] font-semibold">
            <CheckIcon size={12} className="flex-none" />
            <span className="truncate">{fileName}</span>
          </span>
        )}
      </span>
      <input
        id={inputId}
        type="file"
        accept="image/*,application/pdf"
        className="sr-only"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) onPick(file.name);
        }}
      />
      <label
        htmlFor={inputId}
        className="text-primary hover:text-primary-light flex-none cursor-pointer text-[13px] font-extrabold transition-colors"
      >
        {fileName ? "Replace" : "Upload"}
        <span className="sr-only"> {label}</span>
      </label>
    </li>
  );
}

function PayoutStep({
  initial,
  onBack,
  onDismiss,
  onSave,
}: {
  initial: { bank: string; accountNumber: string; accountName: string } | null;
  onBack: () => void;
  onDismiss: () => void;
  onSave: (payout: { bank: string; accountNumber: string; accountName: string }) => void;
}) {
  const [bank, setBank] = useState(initial?.bank ?? BANKS[2]);
  const [accountNumber, setAccountNumber] = useState(initial?.accountNumber ?? "");
  const [accountName, setAccountName] = useState(initial?.accountName ?? "");
  const [error, setError] = useState<string | null>(null);
  const errorId = useId();

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        const digits = accountNumber.replace(/\s/g, "");
        if (!/^\d{10}$/.test(digits)) {
          setError("A Nigerian account number is 10 digits.");
          return;
        }
        if (accountName.trim().length < 2) {
          setError("Enter the name on the account.");
          return;
        }
        setError(null);
        onSave({ bank, accountNumber: digits, accountName: accountName.trim() });
      }}
    >
      <span className="text-success mb-5 flex size-13 items-center justify-center rounded-[14px] bg-[rgba(74,222,128,0.15)]">
        <CardIcon />
      </span>
      <h2 id="onboarding-title" className="font-display mb-2 text-2xl">
        Where should we pay you?
      </h2>
      <p className="text-fg-subtle mb-6 text-sm leading-relaxed">
        Earnings are paid here on the 1st of each month.
      </p>
      <div className="flex flex-col gap-3.5">
        <SelectField
          label="Bank"
          name="bank"
          value={bank}
          onChange={(event) => setBank(event.target.value)}
          options={BANKS}
        />
        <PlainField
          label="Account number"
          value={accountNumber}
          onChange={setAccountNumber}
          placeholder="0123456789"
          inputMode="numeric"
          maxLength={10}
          describedBy={error ? errorId : undefined}
        />
        <PlainField
          label="Account name"
          value={accountName}
          onChange={setAccountName}
          placeholder="As it appears on the account"
          describedBy={error ? errorId : undefined}
        />
        {error && (
          <p id={errorId} role="alert" className="text-danger text-[12.5px] font-semibold">
            {error}
          </p>
        )}
      </div>

      <StepActions
        onBack={onBack}
        onDismiss={onDismiss}
        primary={
          <Button type="submit" className="flex-1">
            Continue
          </Button>
        }
      />
    </form>
  );
}

function StepActions({
  onBack,
  onDismiss,
  primary,
}: {
  onBack?: () => void;
  onDismiss: () => void;
  primary: React.ReactNode;
}) {
  return (
    <div className="mt-7 flex items-center gap-3">
      {onBack && (
        <Button type="button" variant="outline" onClick={onBack} className="flex-none">
          Back
        </Button>
      )}
      <button
        type="button"
        onClick={onDismiss}
        className="text-fg-subtle hover:text-fg flex-none px-2.5 py-3 text-sm font-bold transition-colors"
      >
        Do this later
      </button>
      {primary}
    </div>
  );
}

function PlainField({
  label,
  value,
  onChange,
  describedBy,
  ...props
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  describedBy?: string;
} & Omit<React.ComponentProps<"input">, "value" | "onChange">) {
  return (
    <label className="block">
      <span className="text-fg-muted mb-1.5 block text-[13px] font-bold">{label}</span>
      <input
        type="text"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-describedby={describedBy}
        className="border-hairline bg-surface-3 text-fg placeholder:text-fg-subtle focus:border-primary w-full rounded-[14px] border-2 px-4 py-3.25 text-sm outline-none transition-colors duration-150"
        {...props}
      />
    </label>
  );
}
