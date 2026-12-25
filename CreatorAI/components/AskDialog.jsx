'use client';

import { useCallback, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';

/**
 * In-app replacement for window.prompt / window.confirm.
 * `ask({ title, description, defaultValue, confirmLabel, input, destructive })`
 * resolves with the entered text (input mode), true (confirm mode) or null when cancelled.
 */
export function useAskDialog() {
  const [request, setRequest] = useState(null);
  const [value, setValue] = useState('');
  const resolveRef = useRef(null);

  const ask = useCallback((options) => new Promise((resolve) => {
    resolveRef.current = resolve;
    setValue(options.defaultValue || '');
    setRequest({ input: true, confirmLabel: 'Save', ...options });
  }), []);

  const close = (result) => {
    resolveRef.current?.(result);
    resolveRef.current = null;
    setRequest(null);
  };

  const submit = (event) => {
    event.preventDefault();
    if (request?.input) {
      const text = value.trim();
      if (text) close(text);
    } else {
      close(true);
    }
  };

  const dialog = (
    <Dialog open={!!request} onOpenChange={(open) => { if (!open) close(null); }}>
      <DialogContent className="max-w-md rounded-[22px]">
        <form onSubmit={submit} className="space-y-5">
          <DialogHeader>
            <DialogTitle>{request?.title}</DialogTitle>
            {request?.description && <DialogDescription>{request.description}</DialogDescription>}
          </DialogHeader>
          {request?.input && (
            <Input
              autoFocus
              value={value}
              onChange={(event) => setValue(event.target.value)}
              placeholder={request.placeholder || ''}
              className="h-10"
            />
          )}
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={() => close(null)}>Cancel</Button>
            <Button type="submit" variant={request?.destructive ? 'destructive' : 'default'} disabled={request?.input && !value.trim()}>
              {request?.confirmLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );

  return { ask, dialog };
}
