import type { Period } from '../utils/period';
import { createContext, useContext } from 'react';
import type { Session, Prefs, Mode } from '../utils/database';
import type { Ledger } from '../utils/storage';
import type { Expense, Category } from '../types';
export interface Actions extends Ledger {
  session: Session;
  analyticsPeriod: Period;
  setAnalyticsPeriod: (value: Period) => void;
  categoryPeriod: Period;
  setCategoryPeriod: (value: Period) => void;
  today: string;
  hidden: boolean;
  toggleAmounts: () => void;
  span: Period;
  selectPeriod: (p: Period) => void;
  inspect: (e: Expense) => void;
  create: (date?: string) => void;
  drill: (p: Period, cat?: string) => void;
  focus?: { p: Period; cat?: string };

  save: (data: Ledger, prefs?: Prefs, change?: { mode: Mode; secret: string }) => Promise<boolean>;
  preferences: (patch: Partial<Prefs>) => Promise<boolean>;
  lock: () => void;
  erase: () => Promise<void>;
  addExpense: (e: Omit<Expense, 'id' | 'createdAt'>) => Promise<boolean>;
  updateExpense: (e: Expense) => Promise<boolean>;
  deleteExpense: (id: string) => Promise<boolean>;
  addCategory: (c: Omit<Category, 'id' | 'isDefault'>) => Promise<boolean>;
  updateCategory: (c: Category) => Promise<boolean>;
  deleteCategory: (id: string) => Promise<boolean>;
}
export const AppContext = createContext<Actions | null>(null);
export function useApp() {
  const value = useContext(AppContext);
  if (!value) throw new Error('Missing SpendWise session');
  return value;
}
