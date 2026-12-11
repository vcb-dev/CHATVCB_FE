export interface EmployeeChild {
  fullName: string;
  dateOfBirth?: string;
}

export interface EmergencyContact {
  name: string;
  relationship: string;
  phone: string;
}

export interface GuardianInfo {
  name: string;
  phone: string;
  occupation?: string;
}

export interface BankAccountInfo {
  bankName: string;
  accountNumber: string;
  branch: string;
}

export interface EmployeeProfile {
  id: string;
  fullName: string;
  email: string;
  avatarUrl?: string;
  startDate: string;
  employeeCode: string;
  employeeSeq: string;
  contractType: string;
  jobTitle: string;
  directManagerName: string;
  managerId?: string | null;
  employmentStatus: string;
  cardColor: string;
  managementBlockCode: string;
  department: string;
  departmentId?: string | null;
  departmentGroup: string;
  departmentGroupId?: string | null;
  specialtyPosition: string;
  gender: string;
  dateOfBirth: string;
  phone: string;
  address: string;
  permanentAddress: string;
  educationLevel: string;
  schoolName: string;
  citizenIdNumber: string;
  citizenIdIssuedPlace: string;
  citizenIdFrontUrl?: string;
  citizenIdBackUrl?: string;
  maritalStatus: string;
  ethnicity: string;
  religion: string;
  socialInsuranceNumber: string;
  children: EmployeeChild[];
  emergencyContact: EmergencyContact;
  guardianFather: GuardianInfo;
  guardianMother: GuardianInfo;
  bankAccount: BankAccountInfo;
  vehicles: string;
  isActive: boolean;
}

/** One field where an existing account differs from HRM ("" = empty) */
export interface EmployeeImportChange {
  field: string;
  label: string;
  from: string;
  to: string;
}

/** HRM import: one working person on HRM, as the import dialog shows them */
export interface EmployeeImportCandidate {
  hrmId: string;
  name: string;
  email: string;
  jobTitle: string | null;
  department: string | null;
  group: string | null;
  /** Chat team the account would join (sale / traffic / kho) */
  chatTeam: string;
  /** Gets the test-phase password; false = Google sign-in only */
  passwordLogin: boolean;
  /** A ChatVCB account with this email already exists */
  hasAccount: boolean;
  /** Where that account differs from HRM; picking the person updates these */
  changes: EmployeeImportChange[];
}

export interface EmployeeImportPreview {
  people: EmployeeImportCandidate[];
  /** Working people on HRM without an email */
  noEmail: number;
  newDepartments: string[];
  /** "Department › Group" */
  newGroups: string[];
}

export interface EmployeeImportResult {
  created: number;
  /** Existing accounts brought in line with HRM */
  updated: number;
  skipped: number;
  failed: { email: string; reason: string }[];
  departmentsCreated: number;
  groupsCreated: number;
  managerSync: boolean;
}
