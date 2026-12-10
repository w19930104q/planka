const { expect } = require('chai');

describe('Card template application', () => {
  it('creates independent card labels and custom field values for concurrent cards', async () => {
    const project = await Project.create({
      id: 'template-project',
      name: 'Template project',
    }).fetch();

    const board = await Board.create({
      id: 'template-board',
      projectId: project.id,
      position: 1,
      name: 'Template board',
    }).fetch();

    const list = await List.qm.createOne({
      id: 'template-list',
      boardId: board.id,
      type: 'active',
      position: 1,
      name: 'Backlog',
    });

    await Label.qm.createOne({
      id: 'template-label',
      boardId: board.id,
      position: 1,
      name: 'Bug',
      color: Label.COLORS[0],
    });

    const template = await CardTemplate.qm.createOne({
      boardId: board.id,
      position: 1,
      name: 'Bug template',
      type: Card.Types.PROJECT,
      description: 'Reproduction steps',
      labels: [
        {
          name: 'Bug',
          color: Label.COLORS[0],
        },
      ],
      customFields: [
        {
          groupPosition: 65536,
          groupName: 'Triage',
          baseCustomFieldGroupId: null,
          fieldPosition: 65536,
          fieldName: 'Priority',
          showOnFrontOfCard: true,
          content: 'High',
        },
      ],
    });

    const cards = await Promise.all(
      [1, 2].map((item) =>
        Card.qm.createOne({
          id: `template-card-${item}`,
          boardId: board.id,
          listId: list.id,
          type: template.type,
          position: item,
          name: `${template.name} ${item}`,
          description: template.description,
        }),
      ),
    );

    const applied = await Promise.all(
      cards.map((card) =>
        sails.helpers.cardTemplates.applyOneToCard.with({
          template,
          card,
          board,
        }),
      ),
    );

    expect(applied[0].cardLabels).to.have.length(1);
    expect(applied[1].cardLabels).to.have.length(1);
    expect(applied[0].cardLabels[0].id).to.not.equal(applied[1].cardLabels[0].id);
    expect(applied[0].cardLabels[0].cardId).to.equal(cards[0].id);
    expect(applied[1].cardLabels[0].cardId).to.equal(cards[1].id);
    expect(applied[0].cardLabels[0].labelId).to.equal(applied[1].cardLabels[0].labelId);

    expect(applied[0].customFieldValues).to.have.length(1);
    expect(applied[1].customFieldValues).to.have.length(1);
    expect(applied[0].customFieldValues[0].cardId).to.equal(cards[0].id);
    expect(applied[1].customFieldValues[0].cardId).to.equal(cards[1].id);
    expect(applied[0].customFieldValues[0].content).to.equal('High');
    expect(applied[1].customFieldValues[0].content).to.equal('High');

    const remainingTemplate = await CardTemplate.qm.getOneById(template.id);
    expect(remainingTemplate).to.not.equal(null);
    await CardTemplate.qm.deleteOne(template.id);

    const remainingCards = await Card.qm.getByIds(cards.map((card) => card.id));
    expect(remainingCards).to.have.length(2);
    expect(await CardLabel.qm.getByCardIds(cards.map((card) => card.id))).to.have.length(2);
    expect(await CustomFieldValue.qm.getByCardIds(cards.map((card) => card.id))).to.have.length(2);

    await CustomFieldValue.qm.delete({
      cardId: cards.map((card) => card.id),
    });
    await CustomField.qm.delete({
      customFieldGroupId: applied.flatMap((item) =>
        item.customFieldGroups.map((group) => group.id),
      ),
    });
    await CustomFieldGroup.qm.delete({
      cardId: cards.map((card) => card.id),
    });
    await CardLabel.qm.delete({
      cardId: cards.map((card) => card.id),
    });
    await Card.qm.delete({
      listId: list.id,
    });
    await Label.qm.delete({
      boardId: board.id,
    });
    await List.qm.deleteOne(list.id);
    await Board.qm.deleteOne(board.id);
    await Project.qm.deleteOne(project.id);
  });
});
