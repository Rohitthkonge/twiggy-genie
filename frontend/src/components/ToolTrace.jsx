export default function ToolTrace({ trace }) {
  return (
    <section>
      <small>RECENT MCP CALLS</small>
      {trace.map(({ name, ok }, i) => (
        <code key={i}>
          {ok ? "✓" : "×"} {name}
        </code>
      ))}
    </section>
  );
}
