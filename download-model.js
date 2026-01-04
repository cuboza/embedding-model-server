#!/usr/bin/env node
/**
 * Скрипт для скачивания embedding модели с Hugging Face
 * Запустите ПЕРЕД деплоем на Railway: npm run download-model
 */

import https from 'https'
import { URL } from 'url'
import { mkdirSync, writeFileSync, existsSync } from 'fs'
import { dirname, join } from 'path'
import { fileURLToPath } from 'url'

const __dirname = dirname(fileURLToPath(import.meta.url))

// Конфигурация
const MODEL_NAME = 'Xenova/paraphrase-multilingual-mpnet-base-v2'
const MODEL_FILES = [
  'config.json',
  'tokenizer.json', 
  'tokenizer_config.json',
  'onnx/model_quantized.onnx'
]

// Функция для скачивания файла
function downloadFile(url, baseUrl = null, timeoutMs = 600000) {
  return new Promise((resolve, reject) => {
    let fullUrl = url
    if (url.startsWith('/')) {
      const base = baseUrl || 'https://huggingface.co'
      fullUrl = base + url
    }
    
    const shortUrl = fullUrl.length > 80 ? fullUrl.substring(0, 80) + '...' : fullUrl
    console.log(`   📥 ${shortUrl}`)
    
    const parsedUrl = new URL(fullUrl)
    
    const request = https.get(fullUrl, { 
      headers: { 'User-Agent': 'Tasker-AI-Model-Server/1.0' }
    }, (response) => {
      // Обработка редиректов
      if ([301, 302, 307, 308].includes(response.statusCode)) {
        const redirectUrl = response.headers.location
        console.log(`   ↪️  Redirect ${response.statusCode}`)
        const redirectBase = `${parsedUrl.protocol}//${parsedUrl.host}`
        return downloadFile(redirectUrl, redirectBase, timeoutMs).then(resolve).catch(reject)
      }
      
      if (response.statusCode !== 200) {
        reject(new Error(`HTTP ${response.statusCode}: ${response.statusMessage}`))
        return
      }
      
      const chunks = []
      let downloadedBytes = 0
      const contentLength = parseInt(response.headers['content-length'] || '0')
      
      response.on('data', chunk => {
        chunks.push(chunk)
        downloadedBytes += chunk.length
        if (contentLength > 10 * 1024 * 1024) {
          const percent = Math.round((downloadedBytes / contentLength) * 100)
          process.stdout.write(`\r   ⏳ Скачивание: ${percent}% (${(downloadedBytes / 1024 / 1024).toFixed(1)}MB)`)
        }
      })
      
      response.on('end', () => {
        if (contentLength > 10 * 1024 * 1024) {
          console.log('')
        }
        resolve(Buffer.concat(chunks))
      })
      
      response.on('error', reject)
    })
    
    request.on('error', reject)
    request.setTimeout(timeoutMs, () => {
      request.destroy()
      reject(new Error(`Timeout after ${timeoutMs / 1000}s`))
    })
  })
}

async function downloadModel() {
  console.log(`\n📦 Скачивание модели: ${MODEL_NAME}`)
  console.log('='.repeat(60))
  
  const modelDir = join(__dirname, 'models', MODEL_NAME, 'resolve', 'main')
  
  for (const file of MODEL_FILES) {
    console.log(`\n📄 Файл: ${file}`)
    
    const filePath = join(modelDir, file)
    
    // Проверяем существует ли файл
    if (existsSync(filePath)) {
      console.log('   ✅ Уже скачан')
      continue
    }
    
    const hfUrl = `https://huggingface.co/${MODEL_NAME}/resolve/main/${file}`
    
    try {
      const buffer = await downloadFile(hfUrl)
      console.log(`   ✅ Скачано: ${(buffer.length / 1024 / 1024).toFixed(2)} MB`)
      
      // Создаем директорию и сохраняем файл
      mkdirSync(dirname(filePath), { recursive: true })
      writeFileSync(filePath, buffer)
      console.log(`   💾 Сохранено: ${filePath}`)
      
    } catch (err) {
      console.error(`   ❌ Ошибка: ${err.message}`)
      process.exit(1)
    }
  }
  
  console.log('\n' + '='.repeat(60))
  console.log('✅ Модель скачана!')
  console.log('\n📋 Следующие шаги:')
  console.log('   1. Закоммитьте папку models/ в репозиторий')
  console.log('   2. Деплойте на Railway: railway up')
  console.log('   3. Добавьте URL сервера в .env:')
  console.log('      VITE_EMBEDDING_MODEL_HOST=https://your-app.railway.app')
}

downloadModel().catch(err => {
  console.error('❌ Критическая ошибка:', err)
  process.exit(1)
})
