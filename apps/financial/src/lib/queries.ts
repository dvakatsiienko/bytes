import { formatCurrency } from './money';
import { prisma } from './prisma';

export async function fetchRevenueList() {
  const revenueList = await prisma.revenue.findMany();

  return revenueList;
}

export async function fetchLatestInvoiceList() {
  const invoiceList = await prisma.invoice.findMany({
    include: {
      customer: {
        select: {
          email:    true,
          imageUrl: true,
          name:     true,
        },
      },
    },
    orderBy: { createdAt: 'desc' },
    take:    5,
  });

  return invoiceList.map((invoice) => ({
    ...invoice,
    amount: formatCurrency(invoice.amount),
  }));
}

export async function fetchCardData() {
  const [ numberOfInvoices, numberOfCustomers, amountsByStatus ] =
    await Promise.all([
      prisma.invoice.count(),
      prisma.customer.count(),
      prisma.invoice.groupBy({
        _sum: { amount: true },
        by:   [ 'status' ],
      }),
    ]);

  const paid =
    amountsByStatus.find((g) => g.status === 'paid')?._sum.amount ?? 0;
  const pending =
    amountsByStatus.find((g) => g.status === 'pending')?._sum.amount ?? 0;

  return {
    numberOfCustomers,
    numberOfInvoices,
    totalPaidInvoices:    formatCurrency(paid),
    totalPendingInvoices: formatCurrency(pending),
  };
}

const ITEMS_PER_PAGE = 6;

export async function fetchInvoiceListFiltered(
  query: string,
  currentPage: number,
) {
  const offset = (currentPage - 1) * ITEMS_PER_PAGE;

  const where = query
    ? { customer: { name: { contains: query, mode: 'insensitive' as const } } }
    : {};

  const invoiceList = await prisma.invoice.findMany({
    include: {
      customer: {
        select: {
          email:    true,
          imageUrl: true,
          name:     true,
        },
      },
    },
    skip: offset,
    take: ITEMS_PER_PAGE,
    where,
  });

  return invoiceList;
}

export async function fetchInvoicesPages(query: string) {
  const where = query
    ? { customer: { name: { contains: query, mode: 'insensitive' as const } } }
    : {};

  const count = await prisma.invoice.count({ where });
  const totalPages = Math.ceil(count / ITEMS_PER_PAGE);

  return totalPages;
}

export function fetchInvoiceById(id: string) {
  return prisma.invoice.findUnique({ where: { id } });
}

export function fetchCustomerList() {
  return prisma.customer.findMany();
}

export function fetchCustomerListFiltered(query: string) {
  const where = query
    ? { name: { contains: query, mode: 'insensitive' as const } }
    : {};

  return prisma.customer.findMany({ where });
}
