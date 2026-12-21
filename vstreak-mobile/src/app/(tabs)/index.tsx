import { Dashboard } from '@/core/dashboard/Dashboard';
import { registry } from '@/modules';

export default function DashboardScreen() {
  return <Dashboard registry={registry} />;
}
