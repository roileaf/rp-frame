// socketlib's message format, kept so clients that haven't reloaded since 1.2.1 still understand ours.
const COMMAND = 0;
const ALL_GMS = 1;
const EVERYONE = 2;

/** One-way messages over Foundry's own module socket. It never echoes a message to its sender. */
export class ModuleSocket {
  constructor(moduleId, { io, user }) {
    Object.assign(this, { io, user, channel: `module.${moduleId}`, handlers: new Map() });
    // The server supplies senderId, so unlike the message it can't be forged by a player.
    io.on(this.channel, (message, senderId) => this.receive(message, senderId));
  }

  /** Handlers run with `this.socketdata.userId` set to the sender. */
  register(name, handler) { this.handlers.set(name, handler); }

  executeForAllGMs(name, ...args) { this.send(name, args, ALL_GMS); }
  executeForOthers(name, ...args) { this.send(name, args, EVERYONE); }
  executeForUsers(name, userIds, ...args) { this.send(name, args, userIds); }

  send(handlerName, args, recipient) {
    this.io.emit(this.channel, { type: COMMAND, handlerName, args, recipient });
  }

  receive(message, senderId) {
    const { handlerName, args, recipient } = message ?? {};
    const handler = this.handlers.get(handlerName);
    if (!handler || !Array.isArray(args) || !this.isFor(recipient)) return;
    return handler.call({ socketdata: { userId: senderId } }, ...args);
  }

  isFor(recipient) {
    if (Array.isArray(recipient)) return recipient.includes(this.user()?.id);
    return recipient === EVERYONE || (recipient === ALL_GMS && Boolean(this.user()?.isGM));
  }
}
