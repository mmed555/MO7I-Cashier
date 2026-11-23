export type EmployeeStatus = 'active' | 'suspended' | 'vacation';

export type AttendanceStatus = 'present' | 'late' | 'absent' | 'excused' | 'half_day';

export type AdvanceStatus = 'pending' | 'approved' | 'disbursed' | 'deducted' | 'rejected';

export type PayrollStatus = 'draft' | 'approved' | 'paid';

export interface EmployeeRole {
  id: number;
  name_ar: string;
  name_en: string;
  is_active?: boolean;
}

export interface Employee {
  id: number;
  tenant_id: number;
  code: string;
  name: string;
  username?: string | null;
  phone?: string | null;
  address?: string | null;
  national_id?: string | null;
  hire_date?: string | null;
  base_salary: number;
  role_id?: number | null;
  user_id?: number | null;
  status: EmployeeStatus;
  department?: string | null;
  job_title?: string | null;
  notes?: string | null;
  role?: EmployeeRole | null;
  created_at?: string;
  updated_at?: string;
}

export interface CreateEmployeeDto {
  name: string;
  code?: string;
  username?: string;
  phone?: string;
  address?: string;
  national_id?: string;
  hire_date?: string;
  base_salary: number;
  role_id?: number;
  user_id?: number;
  pin_code?: string;
  password?: string;
  status?: EmployeeStatus;
  department?: string;
  job_title?: string;
  notes?: string;
}

export interface UpdateEmployeeDto extends Partial<CreateEmployeeDto> {}

export interface AttendanceLog {
  id: number;
  tenant_id: number;
  employee_id: number;
  date: string;
  clock_in?: string | null;
  clock_out?: string | null;
  work_hours: number;
  late_minutes: number;
  overtime_minutes: number;
  status: AttendanceStatus;
  notes?: string | null;
  employee?: Partial<Employee>;
  created_at?: string;
  updated_at?: string;
}

export interface ClockInDto {
  employee_id: number;
  date?: string;
  clock_in?: string;
  shift_start?: string;
  notes?: string;
}

export interface ClockOutDto {
  employee_id: number;
  date?: string;
  clock_out?: string;
  notes?: string;
}

export interface EmployeeAdvance {
  id: number;
  tenant_id: number;
  employee_id: number;
  safe_id: number;
  advance_number: string;
  amount: number;
  deduction_month: string; // "YYYY-MM"
  status: AdvanceStatus;
  request_date: string;
  disbursed_at?: string | null;
  disbursed_by?: number | null;
  deducted_at?: string | null;
  notes?: string | null;
  employee?: Partial<Employee>;
  safe?: {
    id: number;
    name?: string;
    name_ar?: string;
    code?: string;
  };
  created_at?: string;
  updated_at?: string;
}

export interface CreateAdvanceDto {
  employee_id: number;
  safe_id: number;
  amount: number;
  deduction_month: string;
  request_date?: string;
  auto_disburse?: boolean;
  notes?: string;
}

export interface PayrollRecord {
  id: number;
  tenant_id: number;
  employee_id: number;
  payroll_number: string;
  month: number;
  year: number;
  base_salary: number;
  allowances: number;
  overtime_amount: number;
  deductions: number;
  late_penalties: number;
  advances_deducted: number;
  net_salary: number;
  payment_status: PayrollStatus;
  safe_id?: number | null;
  paid_at?: string | null;
  paid_by?: number | null;
  notes?: string | null;
  employee?: Partial<Employee>;
  safe?: {
    id: number;
    name?: string;
    name_ar?: string;
    code?: string;
  };
  created_at?: string;
  updated_at?: string;
}

export interface GeneratePayrollDto {
  month: number;
  year: number;
  employee_ids?: number[];
  custom_adjustments?: Record<number, { allowances?: number; deductions?: number }>;
}

export interface EmployeeStatementSummary {
  base_salary: number;
  total_salaries_paid: number;
  total_allowances: number;
  total_overtime_paid: number;
  total_late_penalties: number;
  total_other_deductions: number;
  total_advances_disbursed: number;
  total_advances_deducted: number;
  outstanding_advances: number;
  attendance: {
    days_present: number;
    total_work_hours: number;
    late_minutes: number;
    overtime_minutes: number;
  };
}

export interface EmployeeStatement {
  employee: Employee;
  summary: EmployeeStatementSummary;
  payrolls: PayrollRecord[];
  advances: EmployeeAdvance[];
}
