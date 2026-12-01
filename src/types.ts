export type Group = {
  school: string;
  locality: string;
  course: string;
  product: string;
  cashPrice: number;
  installmentCount: number;
  phone?: string;
};

export type PublicData = {
  group: Group;
  categories: string[];
};

export type Transfer = { alias: string; holders: string[] };

export type InstallmentStatus =
  | 'upcoming'
  | 'due'
  | 'overdue'
  | 'partial'
  | 'paid'
  | 'review'
  | 'verify';

export type Installment = {
  index: number;
  label: string;
  due: string;
  base: number;
  interest: number;
  confirmed: number;
  balance: number;
  status: InstallmentStatus;
  pending: number;
};

export type PaymentStatus = 'pending' | 'confirmed' | 'rejected';

export type Payment = {
  id: string;
  index: number;
  amount: number;
  date: string;
  reference: string;
  status: PaymentStatus;
  hasReceipt: boolean;
};

export type FamilyData = {
  group: Group;
  student: { id: number; name: string; status: 'active' | 'cash' };
  asOf: string;
  installments: Installment[];
  transfer: Transfer;
  payments: Payment[];
};

export type Settings = {
  baseAmount: number;
  interestAmount: number;
  frequency: 'once' | 'daily' | 'weekly' | 'monthly';
  dueDates: string[];
  asOf: string;
};

export type SourceCell = {
  kind: 'paid' | 'overdue' | 'cash' | 'note' | 'uncertain';
  amount?: number;
  text: string;
  uncertain?: boolean;
};

export type AdminStudent = {
  id: number;
  name: string;
  status: 'active' | 'crossed' | 'cash';
  code: string | null;
  snapshots: (SourceCell | null)[][];
  nameUncertain?: boolean;
  notes?: string;
  marks?: string;
  installments: Installment[];
  balance: number;
};

export type AdminPayment = Payment & { studentId: number; studentName: string };

export type AdminData = PublicData & {
  transfer: Transfer;
  settings: Settings;
  students: AdminStudent[];
  payments: AdminPayment[];
  sources: string[];
  notes: string[];
};
