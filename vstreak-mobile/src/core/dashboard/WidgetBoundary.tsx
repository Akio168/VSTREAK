import { Component, type ReactNode } from 'react';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Text } from '@/ui/Text';

type Props = { title: string; children: ReactNode };
type State = { failed: boolean };

/** Keeps one broken widget from taking down the whole dashboard. */
export class WidgetBoundary extends Component<Props, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <Card>
        <Text variant="label">{this.props.title}</Text>
        <Text variant="caption" tone="muted">
          Something went wrong.
        </Text>
        <Button title="Retry" variant="ghost" onPress={() => this.setState({ failed: false })} />
      </Card>
    );
  }
}
