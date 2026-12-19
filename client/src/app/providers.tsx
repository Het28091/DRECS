'use client';

import { validateField } from '@/lib/fieldValidation';
import { ReactNode } from 'react';
import { AuthProvider } from '@/context/AuthContext';
import { SocketProvider } from '@/context/SocketContext';

/**
 * Wraps all client-side context providers.
 * Imported into the root layout.tsx (server component) to keep the root layout
 * as a server component while giving children access to global contexts.
 */
export function Providers({ children }: { children: ReactNode }) {
  return (
    <AuthProvider>
      <SocketProvider>
        <div className="contents" onInputCapture={event => validateField(event.target)}
          onSubmitCapture={event => {
            const form = event.target;
            if (!(form instanceof HTMLFormElement)) return;
            Array.from(form.elements).forEach(validateField);
            if (!form.reportValidity()) {
              event.preventDefault();
              event.stopPropagation();
            }
          }}>
          {children}
        </div>
      </SocketProvider>
    </AuthProvider>
  );
}
