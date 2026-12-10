/*!
 * Copyright (c) 2026 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

const createOne = (values) => RecurringCardRule.create({ ...values }).fetch();

const getOneById = (id) => RecurringCardRule.findOne(id);

const getByListId = (listId) => RecurringCardRule.find({ listId }).sort('id ASC');

const getByBoardId = (boardId) => RecurringCardRule.find({ boardId }).sort('id ASC');

const updateOne = (criteria, values) => RecurringCardRule.updateOne(criteria).set({ ...values });

const deleteOne = (criteria) => RecurringCardRule.destroyOne(criteria);

const delete_ = (criteria) => RecurringCardRule.destroy(criteria).fetch();

module.exports = {
  createOne,
  getOneById,
  getByListId,
  getByBoardId,
  updateOne,
  deleteOne,
  delete: delete_,
};
