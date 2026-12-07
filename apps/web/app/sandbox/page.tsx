import { PassAndPlayBoard } from '../../components/board/PassAndPlayBoard';
import { PageHeader } from '../../components/ui/PageHeader';

export default function SandboxPage() {
  return (
    <div className="page">
      <PageHeader title="Sandbox" sub="Play locally against a friend or test moves with complete rule validation" />
      <PassAndPlayBoard />
    </div>
  );
}
