import { AssistantScreen } from '@/core/assistant/AssistantScreen';
import { registry } from '@/modules';

const titles = Object.fromEntries(registry.tabs().map((m) => [m.id, m.title]));

export default function AssistantRoute() {
  return <AssistantScreen titles={titles} />;
}
