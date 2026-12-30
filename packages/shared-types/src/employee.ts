export type EmployeeStatus = 'active' | 'suspended' | 'vacation';

export type AttendanceStatus = 'present' | 'late' | 'absent' | 'excused' | 'half_day';

export type AdvanceStatus = 'pending' | 'approved' | 'disbursed' | 'partially_deducted' | 'deducted' | 'rejected';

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
  work_shift_id?: number | null;
  user_id?: number | null;
  has_pin?: boolean;
  status: EmployeeStatus;
  department?: string | null;
  job_title?: string | null;
  notes?: string | null;
  role?: EmployeeRole | null;
  work_shift?: WorkShift | null;
  user?: {
    id: number;
    name: string;
    email: string;
    user_type?: string;
    role_id?: number | null;
    is_active?: boolean;
  } | null;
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
  work_shift_id?: number | null;
  user_id?: number;
  pin_code?: string;
  password?: string;
  status?: EmployeeStatus;
  department?: string;
  job_title?: string;
  notes?: string;
  create_user_account?: boolean;
  email?: string;
  user_password?: string;
}

export interface UpdateEmployeeDto extends Partial<CreateEmployeeDto> {}

export interface EmployeeStats {
  total_count: number;
  active_count: number;
  vacation_count: number;
  suspended_count: number;
  total_monthly_salaries: number;
  without_role_count: number;
  linked_users_count: number;
}

export interface AttendanceStats {
  total_records: number;
  present_count: number;
  late_count: number;
  absent_count: number;
  half_day_count: number;
  excused_count: number;
  total_work_hours: number;
  total_late_minutes: number;
  total_overtime_minutes: number;
}

export interface AdvanceStats {
  pending_count: number;
  approved_count: number;
  disbursed_count: number;
  partially_deducted_count?: number;
  deducted_count: number;
  rejected_count: number;
  pending_amount: number;
  outstanding_amount: number;
  deducted_amount: number;
}

export interface PayrollStats {
  total_net_payroll: number;
  total_advances_deducted: number;
  total_deductions: number;
  total_allowances: number;
  paid_count: number;
  approved_count: number;
  draft_count: number;
  pending_count: number;
}

export interface UpdatePayrollDto {
  allowances?: number;
  deductions?: number;
  overtime_amount?: number;
  late_penalties?: number;
  notes?: string | null;
}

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
  safe_id?: number | null;
  advance_number: string;
  amount: number;
  deducted_amount?: number;
  remaining_amount?: number;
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
    name_en?: string;
    code?: string;
  } | null;
  created_at?: string;
  updated_at?: string;
}

export interface CreateAdvanceDto {
  employee_id: number;
  safe_id?: number | null;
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
  unpaid_leave_days?: number;
  unpaid_leave_deduction?: number;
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
    name_en?: string;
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

export interface WorkShift {
  id: number;
  tenant_id: number;
  name_ar: string;
  name_en?: string | null;
  start_time: string; // "HH:mm"
  end_time: string;   // "HH:mm"
  grace_minutes: number;
  overtime_after_hours: number;
  is_overnight: boolean;
  is_active: boolean;
  employees_count?: number;
  created_at?: string;
  updated_at?: string;
}

export interface WorkShiftStats {
  total_count: number;
  active_count: number;
  overnight_count: number;
  assigned_employees_count: number;
}

export type LeaveType = 'annual' | 'sick' | 'unpaid' | 'emergency';

export type LeaveStatus = 'pending' | 'approved' | 'rejected';

export interface EmployeeLeave {
  id: number;
  tenant_id: number;
  employee_id: number;
  leave_type: LeaveType;
  start_date: string;
  end_date: string;
  days_count: number;
  status: LeaveStatus;
  approved_by?: number | null;
  approved_at?: string | null;
  notes?: string | null;
  employee?: Partial<Employee>;
  approver?: {
    id: number;
    name: string;
  } | null;
  created_at?: string;
  updated_at?: string;
}

export interface LeaveStats {
  pending_count: number;
  approved_count: number;
  rejected_count: number;
  total_days_approved: number;
  unpaid_days_approved: number;
}
