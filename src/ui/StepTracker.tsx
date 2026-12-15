import styles from "./StepTracker.module.css";

export function StepTracker({
  steps,
  current,
  allDone,
}: {
  steps: string[];
  current: number;
  allDone?: boolean;
}) {
  const isDone = (i: number) => i < current || !!allDone;
  return (
    <>
      <ol className={styles.steps} aria-label="Progress">
        {steps.map((label, i) => {
          const done = isDone(i);
          const cur = !done && i === current;
          return (
            <li
              key={label}
              className={[
                styles.step,
                done ? styles.done : cur ? styles.cur : "",
              ].join(" ")}
              aria-current={cur ? "step" : undefined}
            >
              <span className={styles.dot}>{done ? "✓" : i + 1}</span>
              {label}
            </li>
          );
        })}
      </ol>
      <div className={styles.compact}>
        Step {Math.min(current, steps.length - 1) + 1} of {steps.length}
      </div>
    </>
  );
}
