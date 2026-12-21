import { simular, type Isca } from '../simular.ts'

self.onmessage = (e: MessageEvent<Isca>) => self.postMessage(simular(e.data))
