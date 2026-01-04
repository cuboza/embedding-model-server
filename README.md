# Embedding Model Server for Railway

Статический сервер для раздачи Xenova Transformers.js моделей эмбеддингов. Деплойте на Railway для хостинга моделей на собственной инфраструктуре.

## 🚀 Быстрый деплой на Railway

### Вариант 1: Через GitHub (рекомендуется)

1. **Создайте новый репозиторий на GitHub**
   ```bash
   # В папке railway-model-server
   git init
   git add .
   git commit -m "Initial commit"
   git remote add origin https://github.com/YOUR_USERNAME/embedding-model-server.git
   git push -u origin main
   ```

2. **Деплой на Railway**
   - Откройте [railway.app](https://railway.app)
   - Нажмите "New Project" → "Deploy from GitHub repo"
   - Выберите репозиторий `embedding-model-server`
   - Railway автоматически определит Node.js и запустит `npm start`

3. **Настройте домен**
   - В Railway откройте сервис → Settings → Networking
   - Нажмите "Generate Domain" для получения URL
   - URL будет вида: `https://embedding-model-server-production.up.railway.app`

### Вариант 2: Через Railway CLI

```bash
# Установите Railway CLI
npm install -g @railway/cli

# Войдите в аккаунт
railway login

# Создайте проект и деплойте
railway init
railway up
```

## 🔧 Настройка приложения

После получения URL сервера, добавьте его в `.env` вашего приложения:

```env
VITE_EMBEDDING_MODEL_HOST=https://your-server.up.railway.app
```

## 📁 Структура проекта

```
railway-model-server/
├── server.js          # Express сервер с автозагрузкой модели
├── package.json       # Зависимости
├── .gitignore         # Исключает models/ и node_modules/
└── models/            # Создается автоматически при первом запуске
    └── Xenova/
        └── paraphrase-multilingual-mpnet-base-v2/
            └── resolve/main/
                ├── config.json
                ├── tokenizer.json
                ├── tokenizer_config.json
                └── onnx/model_quantized.onnx
```

## 🔄 Как работает автозагрузка

При первом запуске сервер:
1. Проверяет наличие файлов модели
2. Если модель отсутствует - скачивает с Hugging Face (~265 MB)
3. Сохраняет в папку `models/`
4. Запускает Express сервер

⚠️ **Важно**: Первый запуск занимает 2-5 минут из-за загрузки модели. Последующие запуски - мгновенные.

## 📡 API Endpoints

| Endpoint | Описание |
|----------|----------|
| `GET /` | Информация о сервере |
| `GET /health` | Health check |
| `GET /models` | Список доступных моделей |
| `GET /Xenova/.../resolve/main/file` | Файлы модели |

## 🧪 Локальное тестирование

```bash
# Установите зависимости
npm install

# Запустите сервер
npm start

# Проверьте
curl http://localhost:3000/health
```

## ⚙️ Переменные окружения

| Переменная | Описание | По умолчанию |
|------------|----------|--------------|
| `PORT` | Порт сервера | 3000 |

## 🏷️ Версия модели

По умолчанию сервер раздает модель:
- **Xenova/paraphrase-multilingual-mpnet-base-v2**
- Размер: ~265 MB (квантизированная ONNX)
- Поддерживает 50+ языков

Для смены модели отредактируйте `MODEL_NAME` и `MODEL_FILES` в `server.js`.

## 💰 Стоимость Railway

- **Hobby план**: $5/месяц (достаточно для этого сервера)
- **Free tier**: 500 часов в месяц (может быть достаточно для разработки)
- После загрузки модель кэшируется - трафик минимальный

## 🔒 Безопасность

- CORS включен для всех origins (необходимо для браузера)
- Кэширование: ONNX файлы - 1 год, JSON - 1 день
- Сжатие gzip включено

## 🐛 Troubleshooting

**Сервер не запускается на Railway**
- Проверьте логи в Railway Dashboard
- Убедитесь что используется Node.js 18+

**Модель не загружается**
- Проверьте доступность Hugging Face
- Увеличьте timeout в настройках Railway

**CORS ошибки в браузере**
- Убедитесь что используете HTTPS URL
- Проверьте что сервер запущен
