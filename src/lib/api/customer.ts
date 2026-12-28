/** The signed-in customer as the API returns it (camelCased). */
export interface ApiCustomer {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  avatar: string | null;
  joinedAt: string;
}
