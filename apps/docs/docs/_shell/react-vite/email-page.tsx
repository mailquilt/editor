import "@mailquilt/editor";
import { starterEmail } from "./starter-email";

/** A whole editor page. With save-key, the Shell saves the email in the browser. */
export const EmailPage = () => (
  <div style={{ height: "100dvh" }}>
    <mailquilt-shell save-key="my-app:email" value={starterEmail} />
  </div>
);
