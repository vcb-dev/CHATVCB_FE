export const userManagerKeys = {
  all: ["user-managers"] as const,
  list: () => [...userManagerKeys.all, "list"] as const,
  sync: () => [...userManagerKeys.all, "sync"] as const,
};
