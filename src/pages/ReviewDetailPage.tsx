import { useParams } from "react-router-dom";

export function ReviewDetailPage() {
  const { date } = useParams();
  return (
    <section className="panel">
      <h2>复盘详情</h2>
      <p className="lead">日期：{date}</p>
      <p>这里将展示 HTML 预览与 JSON 结构化视图。</p>
    </section>
  );
}