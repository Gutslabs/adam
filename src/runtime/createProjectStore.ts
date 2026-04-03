import { createSqliteProjectStore } from "./createSqliteProjectStore";
import { createSupabaseProjectStore } from "./createSupabaseProjectStore";
import type { ProjectStoreDriver, ProjectStoreOptions } from "./projectStoreTypes";

export * from "./projectStoreTypes";

const resolveProjectStoreDriver = ({
  driver,
  path,
  supabaseUrl,
  supabaseKey,
  supabaseClient,
}: ProjectStoreOptions): ProjectStoreDriver => {
  if (driver) {
    return driver;
  }

  if (path === ":memory:") {
    return "sqlite";
  }

  if (supabaseClient || (supabaseUrl && supabaseKey)) {
    return "supabase";
  }

  return "sqlite";
};

export const createProjectStore = (options: ProjectStoreOptions = {}) => {
  const driver = resolveProjectStoreDriver(options);

  if (driver === "supabase") {
    return createSupabaseProjectStore({
      url: options.supabaseUrl,
      key: options.supabaseKey,
      schema: options.supabaseSchema,
      client: options.supabaseClient,
    });
  }

  return createSqliteProjectStore({
    path: options.path,
  });
};
