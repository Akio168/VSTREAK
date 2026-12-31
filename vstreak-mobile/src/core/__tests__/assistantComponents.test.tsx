import { fireEvent, render, screen } from '@testing-library/react-native';
import { AskCard } from '@/core/assistant/components/AskCard';
import { Composer } from '@/core/assistant/components/Composer';
import { MessageBubble } from '@/core/assistant/components/MessageBubble';
import { Trouble } from '@/core/assistant/components/Notice';
import { ResultCard } from '@/core/assistant/components/ResultCard';
import { Suggestions } from '@/core/assistant/components/Suggestions';

const card = { icon: { ion: 'add' }, title: 'Lunch', detail: 'S$5.50 · Food' };

test('the person’s message is read as theirs, and an answer says what it read', async () => {
  await render(
    <>
      <MessageBubble from="person" text="Hi" />
      <MessageBubble from="assistant" text="Hello" used="Looked at Money" />
    </>,
  );
  expect(screen.getByLabelText('You: Hi')).toBeTruthy();
  expect(screen.getByText('Looked at Money')).toBeTruthy();
});

test('a result can be undone only while it has Undo', async () => {
  const onUndo = jest.fn();
  const view = await render(<ResultCard card={card} onUndo={onUndo} />);
  await fireEvent.press(screen.getByRole('button', { name: 'Undo, Lunch' }));
  expect(onUndo).toHaveBeenCalled();
  await view.rerender(<ResultCard card={card} outcome="Undone" note="Why" />);
  expect(screen.queryByRole('button')).toBeNull();
  expect(screen.getByText('Undone')).toBeTruthy();
  expect(screen.getByText('Why')).toBeTruthy();
});

test('a question is answered by its two buttons, and by neither while disabled', async () => {
  const onConfirm = jest.fn();
  const onCancel = jest.fn();
  const ask = (disabled: boolean) => (
    <AskCard question="Delete this entry?" card={card} confirm="Delete entry" destructive disabled={disabled} onConfirm={onConfirm} onCancel={onCancel} />
  );
  const view = await render(ask(false));
  await fireEvent.press(screen.getByRole('button', { name: 'Delete entry' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Cancel' }));
  await view.rerender(ask(true));
  await fireEvent.press(screen.getByRole('button', { name: 'Delete entry' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Cancel' }));
  expect(onConfirm).toHaveBeenCalledTimes(1);
  expect(onCancel).toHaveBeenCalledTimes(1);
});

test('Send says it is disabled with nothing to send, and Stop takes its place while working', async () => {
  const onSend = jest.fn();
  const onStop = jest.fn();
  const composer = (value: string, canSend: boolean, working = false) => (
    <Composer value={value} onChangeText={jest.fn()} onSend={onSend} working={working} onStop={onStop} canSend={canSend} />
  );
  const view = await render(composer('  ', true));
  expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled();
  await view.rerender(composer('Hi', false));
  expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled();
  await view.rerender(composer('Hi', true));
  await fireEvent.press(screen.getByRole('button', { name: 'Send' }));
  expect(onSend).toHaveBeenCalled();
  await view.rerender(composer('', true, true));
  expect(screen.queryByRole('button', { name: 'Send' })).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Stop' }));
  expect(onStop).toHaveBeenCalled();
});

test('rows that cannot be used say so', async () => {
  const onPress = jest.fn();
  await render(<Suggestions disabled items={[{ icon: { ion: 'add' }, title: 'What is due?', onPress }]} />);
  const row = screen.getByRole('button', { name: 'What is due?' });
  expect(row).toBeDisabled();
  await fireEvent.press(row);
  expect(onPress).not.toHaveBeenCalled();
});

test('trouble offers to try again only when it can', async () => {
  const retry = jest.fn();
  const view = await render(<Trouble text="Couldn’t get an answer." retry={retry} />);
  await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
  expect(retry).toHaveBeenCalled();
  await view.rerender(<Trouble text="Limit" />);
  expect(screen.queryByRole('button')).toBeNull();
});
