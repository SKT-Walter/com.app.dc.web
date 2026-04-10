import { useParams } from "react-router-dom";

export function BacktestDetailPage() {
  const { taskId } = useParams();
  return (
    <section>
      <h2>回测详情</h2>
      <p>taskId: {taskId}</p>
    </section>
  );
}