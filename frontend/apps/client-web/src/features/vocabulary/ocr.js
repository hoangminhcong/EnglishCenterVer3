import { createWorker, OEM, PSM } from 'tesseract.js'
import workerPath from 'tesseract.js/dist/worker.min.js?url'
import corePath from 'tesseract.js-core/tesseract-core-lstm.wasm.js?url'

export async function readVocabularyPhoto(file, signal) {
  signal.throwIfAborted()
  const worker = await new Promise((resolve, reject) => {
    createWorker('eng+vie', OEM.LSTM_ONLY, {
      workerPath, corePath, workerBlobURL: false, langPath: '/vocabulary/ocr',
      errorHandler: () => reject(new Error('Chưa khởi động được bộ nhận dạng chữ. Hãy thử lại.')),
    }).then(resolve, reject)
  })
  const cancel = () => void worker.terminate()
  signal.addEventListener('abort', cancel, { once: true })
  try {
    signal.throwIfAborted()
    await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK, preserve_interword_spaces: '1' })
    const { data } = await worker.recognize(file)
    signal.throwIfAborted()
    return data.text.trim()
  } finally {
    signal.removeEventListener('abort', cancel)
    await worker.terminate()
  }
}
