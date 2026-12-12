"use client";

import { useQuery } from "@tanstack/react-query";
import { Loading } from "@/components/shared";
import {
  configurationQuery,
  type ConfigurationPage,
} from "./configuration-query";
import { useOwnerScope } from "./server-state";
import { SettingsPage, WebsiteEditor } from "./settings";

export function ProductionConfiguration({ page }: { page: ConfigurationPage }) {
  const owner = useOwnerScope();
  const { data, error } = useQuery(configurationQuery(owner, page));
  if (!data) return <Loading error={error?.message} />;
  return (
    <div className="mx-auto w-full max-w-4xl">
      {page === "website" ? (
        <WebsiteEditor workspace={data} revision={data.revision} />
      ) : (
        <SettingsPage workspace={data} revision={data.revision} page={page} />
      )}
    </div>
  );
}
