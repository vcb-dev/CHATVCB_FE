export type OrgUnitStatus = 'active' | 'inactive';

export interface OrgGroup {
  id: string;
  name: string;
  leaderName: string | null;
  memberCount: number;
  status: OrgUnitStatus;
}

export interface OrgDepartment {
  id: string;
  name: string;
  code: string;
  status: OrgUnitStatus;
  /** Active people in the department, with or without a group */
  memberCount: number;
  groups: OrgGroup[];
}

export function orgStructureStats(departments: OrgDepartment[]) {
  const groupCount = departments.reduce((n, d) => n + d.groups.length, 0);
  const memberCount = departments.reduce((n, d) => n + d.memberCount, 0);
  return {
    departmentCount: departments.length,
    groupCount,
    memberCount,
  };
}
