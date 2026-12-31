/** What the app keeps and who else sees it, in plain words. */
export default function Privacy() {
  return (
    <details className="privacy">
      <summary>Privacy</summary>
      <ul>
        <li>When you use AI on a project, its code goes to this app’s server and to Google’s Gemini. Pieces of the code, summaries, your questions and the answers are saved in the app’s database, and other visitors exploring the same public project can get them.</li>
        <li>On Gemini’s free tier, Google can use what is sent to improve its products, and people may review it.</li>
        <li>A folder from your PC is only sent if you allow AI for it. Its saved data stays until you delete it: open the same folder in the same browser and press “Delete this folder’s AI data”.</li>
        <li>If you sign in, we store your GitHub id, username and saved cities, and set one cookie. You can delete your account.</li>
        <li>Your IP address is counted in memory to share out the daily AI limit. The hosting company keeps its own logs, and fonts load from Google.</li>
      </ul>
    </details>
  );
}
