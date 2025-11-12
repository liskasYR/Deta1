import React, { useState, useEffect, useCallback } from 'react';
import { Message, LPTModel } from './types';
import { LPT_MODELS } from './constants';
import { getAiResponseStream, generateImage, getAiResponseWithSearch } from './services/geminiService';
import Header from './components/Header';
import ChatWindow from './components/ChatWindow';
import MessageInput from './components/MessageInput';
import Sidebar from './components/Sidebar';
import VoiceConversation from './components/VoiceConversation';


type Theme = 'light' | 'dark';

function App() {
  const [theme, setTheme] = useState<Theme>('dark');
  const [messages, setMessages] = useState<Message[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [statusText, setStatusText] = useState('');
  const [selectedModelId, setSelectedModelId] = useState<LPTModel>('LPT-3.5');
  const [isVoiceSessionActive, setIsVoiceSessionActive] = useState(false);

  useEffect(() => {
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [theme]);
  
  const toggleTheme = () => {
    setTheme(prevTheme => (prevTheme === 'dark' ? 'light' : 'dark'));
  };

  const handleNewChat = () => {
    setMessages([]);
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault();
        handleNewChat();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const handleSendMessage = async (prompt: string, imageFile?: File) => {
    setIsLoading(true);

    const newUserMessage: Message = {
      id: Date.now().toString(),
      role: 'user',
      content: prompt,
    };
    if (imageFile) {
        const reader = new FileReader();
        reader.onloadend = () => {
            newUserMessage.image = reader.result as string;
            setMessages(prev => [...prev, newUserMessage]);
        };
        reader.readAsDataURL(imageFile);
    } else {
        setMessages(prev => [...prev, newUserMessage]);
    }

    const assistantMessageId = (Date.now() + 1).toString();
    const assistantMessage: Message = {
        id: assistantMessageId,
        role: 'assistant',
        content: '',
    };
    setMessages(prev => [...prev, assistantMessage]);
    
    try {
        const selectedModel = LPT_MODELS.find(m => m.id === selectedModelId)!;
        
        const imageGenRegex = /^(generate|create|draw) an? (image|picture) of/i;
        if (imageGenRegex.test(prompt)) {
            setStatusText('Deta is creating an image...');
            const imagePrompt = prompt.replace(imageGenRegex, '').trim();
            const base64Image = await generateImage(imagePrompt);
            setMessages(prev => prev.map(msg => 
                msg.id === assistantMessageId 
                ? { ...msg, content: `Here is the image of ${imagePrompt}:`, image: `data:image/jpeg;base64,${base64Image}` } 
                : msg
            ));
        } else if (selectedModel.capabilities.includes('search')) {
            setStatusText('Deta is searching the web...');
            const response = await getAiResponseWithSearch([...messages, newUserMessage], prompt, selectedModel.geminiModel);
            const sources = response.candidates?.[0]?.groundingMetadata?.groundingChunks?.map((c: any) => c.web);
             setMessages(prev => prev.map(msg => 
                msg.id === assistantMessageId 
                ? { ...msg, content: response.text, sources: sources?.filter(Boolean) || [] } 
                : msg
            ));

        } else {
            setStatusText('Deta is thinking...');
            let fullResponse = '';
            const responseStream = getAiResponseStream([...messages, newUserMessage], prompt, selectedModel.geminiModel, imageFile);

            for await (const { chunk, sources } of responseStream) {
                fullResponse += chunk;
                setMessages(prev => prev.map(msg => 
                    msg.id === assistantMessageId 
                    ? { ...msg, content: fullResponse, sources: sources?.filter(Boolean) || [] } 
                    : msg
                ));
            }
        }
    } catch (error) {
        console.error("Error calling Gemini API:", error);
        setMessages(prev => prev.map(msg => 
            msg.id === assistantMessageId 
            ? { ...msg, content: "I'm sorry, something went wrong. Please try again." } 
            : msg
        ));
    } finally {
        setIsLoading(false);
        setStatusText('');
    }
  };

  const handleDeleteMessage = (id: string) => {
    const messageIndex = messages.findIndex(msg => msg.id === id);
    if (messageIndex > 0) {
      // Remove the AI message and the preceding user message
      setMessages(prev => prev.slice(0, messageIndex - 1));
    }
  };

  // FIX: Replace findLast and findLastIndex with a backward loop for better compatibility.
  const handleRegenerate = () => {
    let lastUserMessage: Message | undefined;
    let lastUserMessageIndex = -1;
    for (let i = messages.length - 1; i >= 0; i--) {
        if (messages[i].role === 'user') {
            lastUserMessage = messages[i];
            lastUserMessageIndex = i;
            break;
        }
    }

    if (lastUserMessage) {
        // Remove last user message and the assistant response
        setMessages(prev => prev.slice(0, lastUserMessageIndex));
        // Resend the message
        const imageFile = lastUserMessage.image ? dataURLtoFile(lastUserMessage.image, 'uploaded_image.png') : undefined;
        handleSendMessage(lastUserMessage.content, imageFile);
    }
  };

  // Helper to convert data URL back to File for regeneration
  const dataURLtoFile = (dataurl: string, filename: string) => {
    let arr = dataurl.split(','), mime = arr[0].match(/:(.*?);/)![1],
        bstr = atob(arr[1]), n = bstr.length, u8arr = new Uint8Array(n);
    while(n--){
        u8arr[n] = bstr.charCodeAt(n);
    }
    return new File([u8arr], filename, {type:mime});
  }

  return (
    <div className="h-screen w-screen flex font-sans bg-slate-50 dark:bg-slate-900 text-slate-800 dark:text-slate-200 overflow-hidden">
        <Sidebar onNewChat={handleNewChat} isLoading={isLoading} />
        <main className="flex-1 flex flex-col h-full">
            <Header 
                theme={theme}
                toggleTheme={toggleTheme}
                models={LPT_MODELS}
                selectedModel={selectedModelId}
                setSelectedModel={setSelectedModelId}
                isLoading={isLoading}
            />
            <ChatWindow 
                messages={messages} 
                isLoading={isLoading} 
                statusText={statusText} 
                onDelete={handleDeleteMessage}
                onRegenerate={handleRegenerate}
            />
            <MessageInput 
                onSendMessage={handleSendMessage} 
                isLoading={isLoading} 
                onStartVoice={() => setIsVoiceSessionActive(true)}
            />
        </main>
        {isVoiceSessionActive && <VoiceConversation onClose={() => setIsVoiceSessionActive(false)} />}
    </div>
  );
}

export default App;