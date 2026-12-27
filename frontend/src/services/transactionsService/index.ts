import { create } from "./create";
import { getAll } from './getAll';
import { importStatement } from "./importStatement";
import { remove } from "./remove";
import { update } from "./update";

export const transactionsService = {
  create,
  getAll,
  importStatement,
  update,
  remove
}
