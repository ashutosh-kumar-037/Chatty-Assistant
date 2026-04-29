# Chatty Assistant 🤖🎙️

An AI-powered voice assistant built with Electron and Express.js. It features wake-word detection, real-time voice processing, and integration with multiple AI models (Google Gemini, OpenAI).

## 📋 Features

- **Voice Assistant**: Speak to interact with AI models
- **Wake-Word Detection**: Uses Picovoice Porcupine for wake-word activation
- **Multi-AI Support**: Integrates with Google Generative AI and OpenAI APIs
- **Desktop App**: Built with Electron for cross-platform compatibility
- **Backend API**: Express.js server for API services
- **Authentication**: JWT-based authentication with bcryptjs password hashing
- **Twitter Integration**: Twitter API v2 support for social media features

## 🏗️ Project Structure

```
Chatty-Assistant/
├── electron/          # Electron frontend application
│   ├── client/        # Client-side files
│   ├── node_modules/
│   ├── main.js        # Electron main process
│   ├── preload.js     # Preload script for IPC
│   ├── renderer.js    # Renderer process
│   ├── wakeword.js    # Wake-word detection logic
│   └── package.json
│
├── server/            # Express.js backend server
│   ├── node_modules/
│   ├── index.js       # Main server file
│   ├── .env           # Environment variables
│   ├── mcp.tool.js    # Model context protocol tool
│   └── package.json
│
├── .gitignore         # Git ignore file
└── README.md          # This file
```

## 📦 Technology Stack

### Frontend (Electron)
- **Electron**: 28.0.0 - Cross-platform desktop framework
- **Picovoice Porcupine**: Wake-word detection
- **node-record-lpcm16**: Audio recording
- **OpenAI API**: AI model integration

### Backend (Node.js + Express)
- **Express.js**: 5.1.0 - Web framework
- **Google Generative AI**: 0.24.1 - Gemini AI integration
- **OpenAI**: 6.22.0 - ChatGPT integration
- **JWT**: Authentication tokens
- **bcryptjs**: Password hashing
- **Twitter API v2**: Social media integration
- **Zod**: Schema validation
- **MCP SDK**: Model context protocol support

## 🚀 Getting Started

### Prerequisites
- Node.js (v16 or higher)
- npm or yarn
- API keys for:
  - Google Generative AI (Gemini)
  - OpenAI (ChatGPT)
  - Twitter API v2 (optional)

### Installation

1. **Clone the repository**
   ```bash
   git clone <repository-url>
   cd Chatty-Assistant
   ```

2. **Setup Server**
   ```bash
   cd server
   npm install
   ```

3. **Setup Electron App**
   ```bash
   cd ../electron
   npm install
   ```

### Configuration

Create a `.env` file in the `server/` directory:

```env
# AI Model APIs
GOOGLE_API_KEY=your_google_api_key_here
OPENAI_API_KEY=your_openai_api_key_here

# Twitter API (optional)
TWITTER_API_KEY=your_twitter_api_key
TWITTER_API_SECRET=your_twitter_api_secret
TWITTER_BEARER_TOKEN=your_twitter_bearer_token

# JWT & Authentication
JWT_SECRET=your_jwt_secret_key_here

# Server Configuration
PORT=3001
NODE_ENV=development
```

Create a `.env` file in the `electron/` directory if needed:

```env
# Electron app configuration
API_BASE_URL=http://localhost:3001
```

### Running the Application

1. **Start the Backend Server**
   ```bash
   cd server
   npm start
   ```
   Server will run on `http://localhost:3001`

2. **Start the Electron App** (in a new terminal)
   ```bash
   cd electron
   npm start
   ```

## 📖 Usage

1. Launch the Electron application
2. Speak the wake word to activate the assistant
3. Ask your question or give a command
4. The assistant processes your request using configured AI models
5. Receive voice and text responses

## 🔌 API Endpoints

The backend server provides the following API structure:
- Authentication endpoints
- AI model query endpoints
- Twitter integration endpoints
- User profile management

(See `server/index.js` for detailed endpoint documentation)

## 🔐 Security Notes

- **Environment Variables**: Never commit `.env` files to version control
- **API Keys**: Keep all API keys private and secure
- **JWT Tokens**: Store tokens securely on the frontend
- **Password Hashing**: All passwords are hashed with bcryptjs (10 rounds)

## 🐛 Troubleshooting

### Common Issues

**Issue**: "Cannot find module '@google/generative-ai'"
- **Solution**: Run `npm install` in the respective directory (server or electron)

**Issue**: Wake-word detection not working
- **Solution**: Check microphone permissions and ensure Porcupine license key is valid

**Issue**: API connection errors
- **Solution**: Verify API keys in `.env` file and ensure server is running

**Issue**: Electron app won't start
- **Solution**: Clear node_modules and reinstall: `rm -rf node_modules && npm install`

## 📝 Development

### Adding New Features

1. **Backend Feature**: Add new route in `server/index.js`
2. **Frontend Feature**: Update `electron/client/` components
3. **IPC Communication**: Use preload.js for main-renderer communication

### Testing

Currently no automated tests configured. Contributors are welcome to add test suites.

## 🤝 Contributing

1. Create a new branch for your feature
2. Make your changes
3. Test thoroughly
4. Submit a pull request with description

## 📄 License

ISC

## 📞 Support

For issues, questions, or suggestions, please open an issue on the repository.

## 🎯 Future Enhancements

- [ ] Multi-language support
- [ ] Offline mode
- [ ] Local model support
- [ ] Advanced audio processing
- [ ] Web interface
- [ ] Mobile app version
- [ ] Automated test suite
- [ ] CI/CD pipelines

---

**Note**: This project uses AI APIs which may have usage limits and costs. Monitor your API usage accordingly.
