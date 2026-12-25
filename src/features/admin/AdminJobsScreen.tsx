"use client";

import { useState } from "react";
import { GlobalBanner, useBanner } from "@/features/jobs";
import type { ApiProblem } from "@/lib/api/problem";
import { Button, Card } from "@/ui";
import { JobLists, type AdminKey } from "@/features/history";
import styles from "./Admin.module.css";

/** The key stays in memory: it is gone after a reload or on "Lock". */
function AdminKeyForm({
  message,
  onSubmit,
}: {
  message: string | null;
  onSubmit: (key: string) => void;
}) {
  const [value, setValue] = useState("");
  const key = value.trim();
  return (
    <Card as="section" roomy aria-label="Unlock all jobs">
      <form
        className={styles.section}
        onSubmit={(e) => {
          e.preventDefault();
          if (key) onSubmit(key);
        }}
      >
        <label className={styles.heading} htmlFor="admin-key">
          Admin key
        </label>
        {/* No name attribute, so the key can never end up in a form URL. */}
        <input
          id="admin-key"
          className={styles.input}
          type="password"
          autoComplete="off"
          spellCheck={false}
          value={value}
          onChange={(e) => setValue(e.target.value)}
        />
        {message ? (
          <p role="alert" className={styles.note}>
            {message}
          </p>
        ) : null}
        <p className={`small muted ${styles.note}`}>
          The ADMIN_API_KEY of the server. It isn&apos;t saved, so you enter it
          again after a reload.
        </p>
        <div>
          <Button variant="primary" type="submit" disabled={!key}>
            Show all jobs
          </Button>
        </div>
      </form>
    </Card>
  );
}

function deniedMessage(e: ApiProblem, adminKey: AdminKey): string | null {
  if (e.code === "admin_key_missing") return null;
  if (e.code !== "unauthorized")
    return "The admin list isn't available on this server. Check that ADMIN_API_KEY is set there.";
  return adminKey === null
    ? "The server didn't accept the ADMIN_API_KEY from .env."
    : "The server didn't accept this key.";
}

/** Every job on the server, for the operator. */
export function AdminJobsScreen() {
  const banner = useBanner();
  // null: try the key of the web server. undefined: ask for one.
  const [adminKey, setAdminKey] = useState<AdminKey | undefined>(null);
  const [message, setMessage] = useState<string | null>(null);

  const lock = (reason: string | null) => {
    setAdminKey(undefined);
    setMessage(reason);
  };

  return (
    <div className={styles.screen}>
      <div className="row">
        <div>
          <h1 className="h1">All jobs</h1>
          <p className={`lead ${styles.lead}`}>
            Every job on the server in the last 24 hours, from all browsers.
          </p>
        </div>
        {adminKey ? (
          <>
            <span className="spacer" />
            <Button
              variant="secondary"
              size="sm"
              icon="lock"
              onClick={() => {
                banner.dismiss();
                lock(null);
              }}
            >
              Lock
            </Button>
          </>
        ) : null}
      </div>
      <GlobalBanner />
      {adminKey !== undefined ? (
        <JobLists
          key={adminKey === null ? "server-key" : "typed-key"}
          adminKey={adminKey}
          onDenied={(e) => lock(deniedMessage(e, adminKey))}
        />
      ) : (
        <AdminKeyForm
          message={message}
          onSubmit={(key) => {
            setMessage(null);
            setAdminKey(key);
          }}
        />
      )}
    </div>
  );
}
