/*!
 * Copyright (c) 2026 PLANKA Software GmbH
 * Licensed under the Fair Use License: https://github.com/plankanban/planka/blob/master/LICENSE.md
 */

/**
 * @swagger
 * /projects/{id}/copy:
 *   post:
 *     summary: Copy project structure
 *     description:
 *       Creates a project and copies its boards, lists, labels, custom fields and card
 *       templates without cards, comments or actions.
 *     tags:
 *       - Projects
 *     operationId: copyProject
 *     parameters:
 *       - name: id
 *         in: path
 *         required: true
 *         description: ID of the project to copy
 *         schema:
 *           type: string
 *           example: "1357158568008091264"
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - type
 *               - name
 *             properties:
 *               type:
 *                 type: string
 *                 enum: [private, shared]
 *                 description: Type of the new project
 *                 example: private
 *               name:
 *                 type: string
 *                 maxLength: 128
 *                 description: Name of the new project
 *                 example: Development Project Copy
 *               description:
 *                 type: string
 *                 maxLength: 1024
 *                 nullable: true
 *                 description: Description of the new project
 *     responses:
 *       200:
 *         description: Project copied successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required:
 *                 - item
 *                 - included
 *               properties:
 *                 item:
 *                   $ref: '#/components/schemas/Project'
 *                 included:
 *                   type: object
 *                   properties:
 *                     projectManagers:
 *                       type: array
 *                       items:
 *                         $ref: '#/components/schemas/ProjectManager'
 *                     boards:
 *                       type: array
 *                       items:
 *                         $ref: '#/components/schemas/Board'
 *                     boardMemberships:
 *                       type: array
 *                       items:
 *                         $ref: '#/components/schemas/BoardMembership'
 *                     lists:
 *                       type: array
 *                       items:
 *                         $ref: '#/components/schemas/List'
 *                     labels:
 *                       type: array
 *                       items:
 *                         $ref: '#/components/schemas/Label'
 *                     baseCustomFieldGroups:
 *                       type: array
 *                       items:
 *                         $ref: '#/components/schemas/BaseCustomFieldGroup'
 *                     customFieldGroups:
 *                       type: array
 *                       items:
 *                         $ref: '#/components/schemas/CustomFieldGroup'
 *                     customFields:
 *                       type: array
 *                       items:
 *                         $ref: '#/components/schemas/CustomField'
 *       400:
 *         $ref: '#/components/responses/ValidationError'
 *       401:
 *         $ref: '#/components/responses/Unauthorized'
 *       404:
 *         $ref: '#/components/responses/NotFound'
 */

const { idInput } = require('../../../utils/inputs');

const Errors = {
  PROJECT_NOT_FOUND: {
    projectNotFound: 'Project not found',
  },
};

module.exports = {
  inputs: {
    id: {
      ...idInput,
      required: true,
    },
    type: {
      type: 'string',
      isIn: Object.values(Project.Types),
      required: true,
    },
    name: {
      type: 'string',
      minLength: 1,
      maxLength: 128,
      required: true,
    },
    description: {
      type: 'string',
      isNotEmptyString: true,
      maxLength: 1024,
      allowNull: true,
    },
  },

  exits: {
    projectNotFound: {
      responseType: 'notFound',
    },
  },

  async fn(inputs) {
    const { currentUser } = this.req;

    const sourceProject = await Project.qm.getOneById(inputs.id);

    if (!sourceProject) {
      throw Errors.PROJECT_NOT_FOUND;
    }

    const isProjectManager = await sails.helpers.users.isProjectManager(
      currentUser.id,
      sourceProject.id,
    );

    if (!isProjectManager) {
      throw Errors.PROJECT_NOT_FOUND; // Forbidden
    }

    const values = {
      ..._.pick(inputs, ['type', 'name', 'description']),
      name: inputs.name.trim(),
      description: _.isString(inputs.description)
        ? inputs.description.trim() || null
        : inputs.description,
    };

    const result = await sails.helpers.projects.copyOne.with({
      record: sourceProject,
      values,
      actorUser: currentUser,
      request: this.req,
    });

    return {
      item: result.project,
      included: {
        projectManagers: [result.projectManager],
        boards: result.boards,
        boardMemberships: result.boardMemberships,
        lists: result.lists,
        labels: result.labels,
        baseCustomFieldGroups: result.baseCustomFieldGroups,
        customFieldGroups: result.customFieldGroups,
        customFields: result.customFields,
      },
    };
  },
};
