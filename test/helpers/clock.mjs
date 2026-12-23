// Copyright (c) 2026 Kunal Suri (CEA LIST). All rights reserved.
/**
 * Load with `node --import <file URL of this file>`. It moves Date one year ahead, so that a test with a date that
 * expires fails now and not next year. It makes a network connection to another machine throw.
 * Limits: file times, other programs (such as Git) and Intl formats without a date keep the real time. The block
 * covers TCP, TLS, HTTP, fetch and UDP from Node. It does not cover DNS queries or other programs.
 */
import dgram from 'node:dgram';
import net from 'node:net';
import { networkInterfaces } from 'node:os';

const AHEAD = 366 * 24 * 60 * 60 * 1000;
const RealDate = Date;
const now = () => RealDate.now() + AHEAD;

globalThis.Date = new Proxy(RealDate, {
  construct: (target, args, newTarget) => Reflect.construct(target, args.length ? args : [now()], newTarget),
  apply: () => new RealDate(now()).toString(),
  get: (target, key, receiver) => (key === 'now' ? now : Reflect.get(target, key, receiver)),
});
RealDate.prototype.constructor = globalThis.Date;

const own = new Set(Object.values(networkInterfaces()).flat().map((entry) => entry.address));

function check(host) {
  const name = String(host || 'localhost').toLowerCase().replace(/^::ffff:/, '');
  if (name === 'localhost' || name === '::1' || name === '::' || name === '0.0.0.0') return;
  if (/^127(\.\d+){3}$/.test(name) || own.has(name)) return;
  throw new Error(`Tests must not use the network: connection to ${host}`);
}

const connect = net.Socket.prototype.connect;
net.Socket.prototype.connect = function guardedConnect(...args) {
  // Node also passes one array: [options, callback].
  const first = Array.isArray(args[0]) ? args[0][0] : args[0];
  if (typeof first === 'object' && first !== null) {
    if (!first.path) check(first.host);
  } else if (typeof first === 'number' || /^\d+$/.test(first)) {
    check(typeof args[1] === 'string' ? args[1] : undefined);
  }
  return connect.apply(this, args);
};

for (const method of ['send', 'connect']) {
  const real = dgram.Socket.prototype[method];
  dgram.Socket.prototype[method] = function guarded(...args) {
    // The address is the last text argument. The first argument of send() is the message.
    check(args.slice(method === 'send' ? 1 : 0).findLast((value) => typeof value === 'string'));
    return real.apply(this, args);
  };
}
