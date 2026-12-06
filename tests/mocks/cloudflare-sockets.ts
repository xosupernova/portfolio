export interface MockSmtpSocket {
  readable: ReadableStream<Uint8Array>;
  writable: WritableStream<Uint8Array>;
  closed: Promise<void>;
  close: () => Promise<void>;
  startTls: () => MockSmtpSocket;
}

type ConnectHandler = (
  address: { hostname: string; port: number },
  options?: { secureTransport?: string },
) => MockSmtpSocket;

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export function createMockSmtpSocket(
  responses: string[],
  capturedWrites: string[],
): MockSmtpSocket {
  let controllerRef: ReadableStreamDefaultController<Uint8Array> | null = null;
  let idx = 0;
  let closed = false;

  const pushNext = () => {
    if (controllerRef && idx < responses.length) {
      controllerRef.enqueue(encoder.encode(responses[idx++]));
    }
  };

  const readable = new ReadableStream<Uint8Array>({
    start(controller) {
      controllerRef = controller;
      // Server sends initial 220 greeting on connect
      pushNext();
    },
  });

  const writable = new WritableStream<Uint8Array>({
    write(chunk) {
      capturedWrites.push(decoder.decode(chunk));
      pushNext();
    },
  });

  const socket: MockSmtpSocket = {
    readable,
    writable,
    closed: Promise.resolve(),
    async close() {
      if (!closed) {
        closed = true;
        try {
          controllerRef?.close();
        } catch {
          // Already closed
        }
      }
    },
    startTls() {
      return socket;
    },
  };

  return socket;
}

let customConnect: ConnectHandler | null = null;

export function setMockSocketConnect(handler: ConnectHandler | null): void {
  customConnect = handler;
}

export function connect(
  address: { hostname: string; port: number },
  options?: { secureTransport?: string },
): MockSmtpSocket {
  if (customConnect) {
    return customConnect(address, options);
  }
  return createMockSmtpSocket(
    [
      '220 SpaceMail.com Mail Node\r\n',
      '250-mail.spacemail.com\r\n250 AUTH PLAIN LOGIN\r\n',
      '235 2.7.0 Authentication successful\r\n',
      '250 2.1.0 Ok\r\n',
      '250 2.1.5 Ok\r\n',
      '354 End data with <CR><LF>.<CR><LF>\r\n',
      '250 2.0.0 Ok: queued\r\n',
      '221 2.0.0 Bye\r\n',
    ],
    [],
  );
}
