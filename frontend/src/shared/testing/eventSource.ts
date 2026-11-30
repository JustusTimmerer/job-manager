export class FakeEventSource extends EventTarget {
  static readonly instances: FakeEventSource[] = [];

  readonly url: string;
  closed = false;

  constructor(url: string) {
    super();
    this.url = url;
    FakeEventSource.instances.push(this);
  }

  close() {
    this.closed = true;
  }

  static emit(type: string, data?: string) {
    for (const source of FakeEventSource.instances) {
      if (!source.closed)
        source.dispatchEvent(new MessageEvent(type, { data }));
    }
  }

  static reset() {
    FakeEventSource.instances.length = 0;
  }
}
