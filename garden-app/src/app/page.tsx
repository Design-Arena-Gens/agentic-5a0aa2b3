import styles from "./page.module.css";
import { Questionnaire } from "@/components/Questionnaire";

export default function Home() {
  return (
    <div className={styles.page}>
      <Questionnaire />
    </div>
  );
}
