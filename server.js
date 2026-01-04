/**
 * Static server for Xenova Transformers.js embedding models
 * Deploy to Railway to host models on your own infrastructure
 * 
 * Auto-downloads model on first start if not present
 */

import express from 'express'
import cors from 'cors'
import compression from 'compression'
import https from 'https'
import { URL } from 'url'
import { fileURLToPath } from 'url'
import { dirname, join } from 'path'
import { existsSync, readdirSync, statSync, mkdirSync, writeFileSync } from 'fs'

const __filename = fileURLToPath(import.meta.url)
const __dirname = dirname(__filename)

// Model configuration
const MODEL_NAME = 'Xenova/paraphrase-multilingual-mpnet-base-v2'
const MODEL_FILES = [
  'config.json',
  'tokenizer.json', 
  'tokenizer_config.json',
  'onnx/model_quantized.onnx'
]

const app = express()

// Enable gzip compression for faster transfers
app.use(compression())

// Enable CORS for all origins (required for browser access)
app.use(cors({
  origin: '*',
  methods: ['GET', 'HEAD', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Range', 'Accept-Encoding'],
  exposedHeaders: ['Content-Length', 'Content-Range', 'Accept-Ranges']
}))

// Cache control headers for static files
const cacheControl = (req, res, next) => {
  // ONNX models are large, cache for 1 year
  if (req.path.endsWith('.onnx')) {
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable')
  } 
  // JSON configs cache for 1 day
  else if (req.path.endsWith('.json')) {
    res.setHeader('Cache-Control', 'public, max-age=86400')
  }
  next()
}

app.use(cacheControl)

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({ 
    status: 'ok', 
    timestamp: new Date().toISOString(),
    models: getAvailableModels()
  })
})

// Root endpoint
app.get('/', (req, res) => {
  res.json({
    name: 'Embedding Model Server',
    models: getAvailableModels(),
    usage: 'Set VITE_EMBEDDING_MODEL_HOST to this server URL'
  })
})

// List available models
app.get('/models', (req, res) => {
  res.json(getAvailableModels())
})

// Serve model files from /models directory
// URL structure matches Hugging Face: /Xenova/model-name/resolve/main/file.json
app.use('/', express.static(join(__dirname, 'models'), {
  index: false,
  dotfiles: 'deny',
  setHeaders: (res, filePath) => {
    // Set correct content types
    if (filePath.endsWith('.onnx')) {
      res.setHeader('Content-Type', 'application/octet-stream')
    } else if (filePath.endsWith('.json')) {
      res.setHeader('Content-Type', 'application/json')
    }
  }
}))

// Helper function to list available models
function getAvailableModels() {
  const modelsDir = join(__dirname, 'models', 'Xenova')
  const models = []
  
  try {
    if (existsSync(modelsDir)) {
      const dirs = readdirSync(modelsDir, { withFileTypes: true })
      for (const dir of dirs) {
        if (dir.isDirectory()) {
          // Get model size
          const modelPath = join(modelsDir, dir.name, 'resolve', 'main')
          let size = 0
          try {
            if (existsSync(modelPath)) {
              const files = readdirSync(modelPath, { recursive: true })
              for (const file of files) {
                const filePath = join(modelPath, file)
                const stat = statSync(filePath)
                if (stat.isFile()) {
                  size += stat.size
                }
              }
            }
          } catch {}
          
          models.push({
            name: `Xenova/${dir.name}`,
            path: `/Xenova/${dir.name}/resolve/main/`,
            size: `${(size / 1024 / 1024).toFixed(1)} MB`
          })
        }
      }
    }
  } catch (err) {
    console.error('Error listing models:', err)
  }
  
  return models
}

// Download file with redirect support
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
      // Handle redirects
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
          process.stdout.write(`\r   ⏳ Downloading: ${percent}% (${(downloadedBytes / 1024 / 1024).toFixed(1)}MB)`)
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

// Check if model exists
function isModelDownloaded() {
  const modelDir = join(__dirname, 'models', MODEL_NAME, 'resolve', 'main')
  for (const file of MODEL_FILES) {
    const filePath = join(modelDir, file)
    if (!existsSync(filePath)) {
      return false
    }
  }
  return true
}

// Download model if not present
async function ensureModelDownloaded() {
  if (isModelDownloaded()) {
    console.log(`✅ Model ${MODEL_NAME} already downloaded`)
    return
  }
  
  console.log(`\n📦 Downloading model: ${MODEL_NAME}`)
  console.log('='.repeat(60))
  
  const modelDir = join(__dirname, 'models', MODEL_NAME, 'resolve', 'main')
  
  for (const file of MODEL_FILES) {
    console.log(`\n📄 File: ${file}`)
    
    const filePath = join(modelDir, file)
    
    // Check if file exists
    if (existsSync(filePath)) {
      console.log('   ✅ Already exists')
      continue
    }
    
    const hfUrl = `https://huggingface.co/${MODEL_NAME}/resolve/main/${file}`
    
    try {
      const buffer = await downloadFile(hfUrl)
      console.log(`   ✅ Downloaded: ${(buffer.length / 1024 / 1024).toFixed(2)} MB`)
      
      // Create directory and save file
      mkdirSync(dirname(filePath), { recursive: true })
      writeFileSync(filePath, buffer)
      console.log(`   💾 Saved: ${filePath}`)
      
    } catch (err) {
      console.error(`   ❌ Error: ${err.message}`)
      throw err
    }
  }
  
  console.log('\n' + '='.repeat(60))
  console.log('✅ Model downloaded successfully!')
}

// 404 handler with helpful message
app.use((req, res) => {
  res.status(404).json({
    error: 'Model file not found',
    requested: req.path,
    availableModels: getAvailableModels(),
    hint: 'Make sure the model is downloaded. The server auto-downloads on start.'
  })
})

// Start server with model download
async function start() {
  try {
    // Download model if not present
    await ensureModelDownloaded()
    
    const PORT = process.env.PORT || 3000
    app.listen(PORT, '0.0.0.0', () => {
      console.log(`\n🚀 Embedding Model Server running on port ${PORT}`)
      console.log(`📦 Available models:`, getAvailableModels())
      console.log(`\n💡 Usage:`)
      console.log(`   Set VITE_EMBEDDING_MODEL_HOST to this server URL`)
    })
  } catch (err) {
    console.error('❌ Failed to start server:', err)
    process.exit(1)
  }
}

start()
