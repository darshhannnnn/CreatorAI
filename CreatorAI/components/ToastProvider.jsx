'use client';

import { Toaster } from 'react-hot-toast';

const base = {
  background: 'var(--card)',
  color: 'var(--card-foreground)',
  border: '1px solid var(--border)',
  boxShadow: '0 24px 50px -30px rgba(24, 25, 29, .45)',
};

export default function ToastProvider() {
  return (
    <Toaster
      position="top-center"
      reverseOrder={false}
      gutter={8}
      containerStyle={{ top: '84px' }}
      toastOptions={{
        duration: 4000,
        style: {
          ...base,
          padding: '12px 16px',
          borderRadius: '12px',
          fontSize: '14px',
          fontWeight: 500,
          maxWidth: '500px',
        },
        success: {
          duration: 3000,
          style: { ...base, borderColor: 'color-mix(in oklab, var(--mint) 45%, transparent)' },
          iconTheme: { primary: 'var(--mint)', secondary: 'var(--card)' },
        },
        error: {
          duration: 5000,
          style: { ...base, borderColor: 'color-mix(in oklab, var(--destructive) 45%, transparent)' },
          iconTheme: { primary: 'var(--destructive)', secondary: 'var(--card)' },
        },
        loading: {
          style: { ...base, borderColor: 'color-mix(in oklab, #7c8cff 45%, transparent)' },
          iconTheme: { primary: '#7c8cff', secondary: 'var(--card)' },
        },
      }}
    />
  );
}
