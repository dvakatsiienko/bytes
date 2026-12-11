'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';

import type { InvoiceFormErrors, InvoiceRecord } from './schemas';

export const useCreateInvoice = () => {
  const queryClient = useQueryClient();
  const router = useRouter();

  return useMutation({
    mutationFn: async (data: InvoiceRecord) => {
      const response = await fetch('/api/invoices', {
        body: JSON.stringify(data),
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      });

      const json = await response.json();

      if (!response.ok) throw json;

      return json;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: invoicesKey });
      router.push('/dashboard/invoices');
    },
  });
};

export const useUpdateInvoice = () => {
  const queryClient = useQueryClient();
  const router = useRouter();

  return useMutation({
    mutationFn: async (data: InvoiceRecord & { id: string }) => {
      const response = await fetch('/api/invoices', {
        body: JSON.stringify(data),
        headers: { 'Content-Type': 'application/json' },
        method: 'PUT',
      });

      const json = await response.json();

      if (!response.ok) throw json;

      return json;
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: invoicesKey });
      queryClient.invalidateQueries({ queryKey: invoiceKey(variables.id) });
      router.push('/dashboard/invoices');
    },
  });
};

export const useDeleteInvoice = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      const response = await fetch(`/api/invoices/${id}`, {
        method: 'DELETE',
      });

      const json = await response.json();

      if (!response.ok) throw json;

      return json;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: invoicesKey });
    },
  });
};

/* Helpers */
const invoicesKey = ['invoices'] as const;
const invoiceKey = (id: string) => ['invoice', id] as const;

/* Types */
export type MutationError = {
  errors?: InvoiceFormErrors;
  message?: string;
};
