import { prisma } from '../config/prisma.js';
import { resolveOrganization } from '../services/finOrganization.service.js';
import { customerSheet, customersCsv, customersView, recordCustomerReminder, updateCustomer } from '../services/finCustomers.service.js';

// ECR-0075 (2026-12-07): clients, what they owe, their credit limit and reminders.
const read = (req) => resolveOrganization(prisma, req, 'customers.read');

export const getCustomers = async (req, res) => res.json(await customersView(prisma, await read(req)));
export const getCustomer = async (req, res) => res.json(await customerSheet(prisma, await read(req), req.params.id));
export const getCustomersCsv = async (req, res) => {
  const { name, body } = await customersCsv(prisma, await read(req));
  res.set('Content-Type', 'text/csv; charset=utf-8');
  res.set('Content-Disposition', `attachment; filename="${name}"`);
  res.send(body);
};
export const patchCustomer = async (req, res) => res.json({ client: await updateCustomer(prisma, await resolveOrganization(prisma, req, 'contacts.write'), req.params.id, req.body) });
export const postCustomerReminder = async (req, res) => res.status(201).json({ rappel: await recordCustomerReminder(prisma, await resolveOrganization(prisma, req, 'documents.write'), req.params.id, req.body) });
