import { ArcadeSession } from "./arcade-session.mjs";
let session;
self.onmessage = ({ data }) => {
  try {
    if (data.code !== undefined) {
      session = new ArcadeSession(data.code);
      self.postMessage(session.advance());
    } else if (session && !session.vm.done)
      self.postMessage(session.send(data.key));
  } catch (error) {
    session = null;
    self.postMessage({ error: error.message });
  }
};
