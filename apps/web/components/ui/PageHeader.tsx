// The one header every section page uses, so title, subtitle and buttons sit in the same place everywhere.
import React from 'react';

export function PageHeader({ title, sub, children }: { title: React.ReactNode; sub: React.ReactNode; children?: React.ReactNode }) {
  return (
    <header className="page-head">
      <div className="min-w-0">
        <h1 className="h1">{title}</h1>
        <div className="page-sub">{sub}</div>
      </div>
      {children && <div className="page-actions">{children}</div>}
    </header>
  );
}
