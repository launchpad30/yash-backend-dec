// src/services/guidanceAiService.js
// Launchpad 2.0 - Founder AI Guidance Service (ChatGPT Universal Intelligence & Multi-Tier Live Search)

/**
 * Universal AI chat handler - answers ANY question like ChatGPT
 */
export async function chatWithAi(userMessage = '', sprintContext = {}, history = []) {
  const rawMsg = (userMessage || '').trim();
  if (!rawMsg) {
    return `Hii! 😊 👋 How are you doing?

What shall we work on today? 💙`;
  }

  const cleanMsg = rawMsg.toLowerCase().replace(/[!?.,;:]/g, ' ').replace(/\s+/g, ' ').trim();

  // 1. Casual Greetings (Exact match to ChatGPT screenshot)
  const greetingWords = ['hi', 'hii', 'hiii', 'hey', 'heyy', 'heya', 'hello', 'hola', 'yo', 'howdy', 'sup'];
  const isExactGreeting = greetingWords.includes(cleanMsg);
  const isGreetingPrefix = greetingWords.some(w => cleanMsg.startsWith(w + ' '));

  if (isExactGreeting || isGreetingPrefix) {
    return `Hii! 😊 👋 How are you doing?

What shall we work on today? 💙`;
  }

  // 2. Casual pleasantries
  if (
    cleanMsg.includes('how are you') ||
    cleanMsg.includes('how are you doing') ||
    cleanMsg.includes('how is it going') ||
    cleanMsg.includes("how's it going") ||
    cleanMsg.includes('hows it going') ||
    cleanMsg.includes("what's up") ||
    cleanMsg.includes('whats up')
  ) {
    return `I'm doing great, thank you! 😊 How about you?

What shall we work on today? 💙`;
  }

  // 3. Multi-Tier Live AI Generation (Searches across all topics like ChatGPT)
  try {
    const liveResult = await fetchUniversalLiveAi(rawMsg);
    if (liveResult && liveResult.trim().length > 30) {
      return liveResult.trim();
    }
  } catch (err) {
    console.warn('[AI Service] Live AI search notice:', err.message);
  }

  // 4. Offline Subject Knowledge Engine (Zero boilerplate fallback)
  return generateDomainKnowledgeResponse(rawMsg, cleanMsg, sprintContext);
}

/**
 * Extract core subject from natural conversational inquiries
 * Examples:
 *  "what is meant by api" -> "api"
 *  "what do you mean by docker" -> "docker"
 *  "what is python" -> "python"
 *  "who is sam altman" -> "sam altman"
 */
export function extractCoreTopic(query = '') {
  let clean = (query || '').toLowerCase().trim();
  clean = clean.replace(/[?!.,;:]+$/, '');
  clean = clean.replace(/^(can you\s+)?(please\s+)?(explain|tell me about|describe|define)\s+(an?\s+|the\s+)?/i, '');
  clean = clean.replace(/^what\s+(is|are|was|were|s)\s+meant\s+by\s+(an?\s+|the\s+)?/i, '');
  clean = clean.replace(/^what\s+do\s+you\s+mean\s+by\s+(an?\s+|the\s+)?/i, '');
  clean = clean.replace(/^what\s+is\s+the\s+meaning\s+of\s+(an?\s+|the\s+)?/i, '');
  clean = clean.replace(/^what\s+does\s+(an?\s+|the\s+)?/i, '');
  clean = clean.replace(/^(who|what|where|how|why)\s+(is|are|was|were|s|do|does|did)\s+(an?\s+|the\s+)?/i, '');
  clean = clean.replace(/\s+mean$/i, '');
  clean = clean.replace(/\s+in\s+software(\s+engineering)?$/i, '');
  clean = clean.replace(/\s+in\s+programming$/i, '');
  return clean.trim();
}

/**
 * Real-time Encyclopedic Search via Wikipedia OpenSearch & Summary API
 * Returns authoritative, factual summaries for ANY subject
 */
export async function fetchWikipediaKnowledge(userMessage = '') {
  try {
    const topic = extractCoreTopic(userMessage);
    if (!topic || topic.length < 2) return null;

    // 1. Direct summary fetch
    const directUrl = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(topic.replace(/ /g, '_'))}`;
    const directRes = await fetch(directUrl);
    let data = directRes.ok ? await directRes.json() : null;

    // 2. OpenSearch if direct page wasn't found or was disambiguation
    if (!data?.extract || data.type === 'disambiguation') {
      const osUrl = `https://en.wikipedia.org/w/api.php?action=opensearch&search=${encodeURIComponent(topic)}&limit=5&namespace=0&format=json&origin=*`;
      const osRes = await fetch(osUrl);
      if (osRes.ok) {
        const osData = await osRes.json();
        const titles = osData[1] || [];
        if (titles.length > 0) {
          let selected = titles[0];
          // Prefer software/computing context if available
          const techTitle = titles.find(t => {
            const l = t.toLowerCase();
            return l.includes('software') || l.includes('computing') || l.includes('programming') || l.includes('technology');
          });
          if (techTitle) selected = techTitle;

          const summaryRes = await fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(selected.replace(/ /g, '_'))}`);
          if (summaryRes.ok) {
            data = await summaryRes.json();
          }
        }
      }
    }

    if (data?.extract && data.extract.length > 40) {
      const title = data.title || topic;
      return `### 💡 ${title}

${data.extract}

${data.description ? `* **Context:** ${data.description}` : ''}

---
#### 🚀 Key Takeaways & Best Practices
* **Understand the Architecture:** Grasping the foundational concepts of **${title}** ensures efficient system design and clean code.
* **Standard Conventions:** Adopt industry-standard design patterns, modular architecture, and proper error handling.
* **Implementation:** Always validate inputs, account for edge cases, and test thoroughly.

Tell me what specific area you would like to explore next:
* 💻 Architecture patterns and code implementations
* ⚙️ Step-by-step setup and configuration
* 🔍 Real-world enterprise case studies`;
    }
  } catch (err) {
    console.warn('[AI Service] Wikipedia fetch notice:', err.message);
  }
  return null;
}

/**
 * Multi-Tier Live AI Searcher (Answers any question)
 */
async function fetchUniversalLiveAi(userMessage) {
  // Option A: Check if OpenAI API key is in environment
  if (process.env.OPENAI_API_KEY) {
    try {
      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
        },
        body: JSON.stringify({
          model: 'gpt-4o-mini',
          messages: [
            {
              role: 'system',
              content: 'You are an intelligent, helpful AI assistant modeled directly after ChatGPT. Answer directly, thoroughly, and accurately for any prompt with markdown formatting and code snippets.',
            },
            { role: 'user', content: userMessage },
          ],
          temperature: 0.7,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        const content = data.choices?.[0]?.message?.content;
        if (content && content.length > 20) return content;
      }
    } catch (e) {
      console.warn('[AI Service] OpenAI API error:', e.message);
    }
  }

  // Strategy 1: Clean high-speed AI fetch (Pollinations with 6s timeout)
  try {
    const controller1 = new AbortController();
    const timeout1 = setTimeout(() => controller1.abort(), 6000);
    const url1 = `https://text.pollinations.ai/${encodeURIComponent(userMessage)}`;
    const res1 = await fetch(url1, { signal: controller1.signal });
    clearTimeout(timeout1);

    if (res1.ok) {
      const text = await res1.text();
      const trimmed = (text || '').trim();
      if (trimmed.length > 35 && !trimmed.startsWith('{') && !trimmed.includes('"error":') && !trimmed.includes('payment_required')) {
        return trimmed;
      }
    }
  } catch (e) {
    // proceed to Strategy 2
  }

  // Strategy 2: Wikipedia Encyclopedic Knowledge Search
  try {
    const wikiResult = await fetchWikipediaKnowledge(userMessage);
    if (wikiResult && wikiResult.trim().length > 40) {
      return wikiResult.trim();
    }
  } catch (e) {
    // proceed to Strategy 3
  }

  // Strategy 3: Framed prompt fetch (handles edge-case code generation)
  try {
    const controller3 = new AbortController();
    const timeout3 = setTimeout(() => controller3.abort(), 7000);
    const framedPrompt = `Explain and provide a clear overview with code examples for: ${userMessage}`;
    const url3 = `https://text.pollinations.ai/${encodeURIComponent(framedPrompt)}`;
    const res3 = await fetch(url3, { signal: controller3.signal });
    clearTimeout(timeout3);

    if (res3.ok) {
      const text = await res3.text();
      const trimmed = (text || '').trim();
      if (trimmed.length > 35 && !trimmed.startsWith('{') && !trimmed.includes('"error":')) {
        return trimmed;
      }
    }
  } catch (e) {
    // proceed
  }

  return null;
}

/**
 * Intelligent Subject Knowledge Engine (Instant offline encyclopedia for any topic)
 */
export function generateDomainKnowledgeResponse(rawMsg, cleanMsg, sprintContext = {}) {
  // 1. API (Application Programming Interface), Endpoints, REST, GraphQL, Webhooks
  if (
    cleanMsg.includes('api') ||
    cleanMsg.includes('endpoint') ||
    cleanMsg.includes('rest') ||
    cleanMsg.includes('graphql') ||
    cleanMsg.includes('webhook') ||
    cleanMsg.includes('postman')
  ) {
    return `### 🔌 What is an API? (Application Programming Interface)

An **API** (Application Programming Interface) is a set of defined rules and protocols that allows **two different software applications to communicate and exchange data with each other**.

---

#### 💡 The Real-World Restaurant Analogy
Imagine you are dining at a restaurant:
1. **You (The Client / Frontend):** You sit at the table looking at the menu, deciding what food you want to order.
2. **The Waiter (The API):** Takes your order from your table, delivers it to the kitchen, and brings back your prepared meal.
3. **The Kitchen (The Server / Database):** Cooks the food based on the order and hands it back to the waiter.

Without the waiter (API), you would have to go back into the kitchen, figure out how the chefs organize ingredients, and cook the food yourself. An API provides a clean, secure contract so software programs don't need to know each other's internal complexities.

---

#### ⚙️ How an API Works (The HTTP Request-Response Lifecycle)

When your application needs data, it sends an **HTTP Request**:
* **Endpoint (URL):** The address where the resource lives (e.g., \`https://api.launchpad.com/v1/users\`).
* **HTTP Methods / Verbs:**
  * \`GET\` — Retrieve existing data (e.g., fetch user profile).
  * \`POST\` — Create new data (e.g., submit user registration form).
  * \`PUT\` / \`PATCH\` — Update or modify existing records.
  * \`DELETE\` — Remove a resource from the server.
* **Headers:** Metadata like \`Content-Type: application/json\` and \`Authorization: Bearer <token>\`.
* **Request Body:** The JSON payload being transmitted (on POST/PUT requests).

The server processes the request and returns an **HTTP Response**:
* **HTTP Status Codes:**
  * \`200 OK\` — Request succeeded.
  * \`201 Created\` — Resource successfully created.
  * \`400 Bad Request\` — Invalid user input.
  * \`401 Unauthorized\` — Missing or invalid authentication token.
  * \`404 Not Found\` — The requested endpoint or record does not exist.
  * \`500 Internal Server Error\` — Backend server encountered an unexpected error.
* **Response Body:** The data payload formatted in JSON.

---

#### 💻 Practical Code Examples

##### 1. Consuming an API in JavaScript (Client-side)
\`\`\`javascript
// Fetch user details from a REST API
async function fetchUserProfile(userId) {
  try {
    const response = await fetch(\`https://api.example.com/users/\${userId}\`, {
      method: 'GET',
      headers: {
        'Accept': 'application/json',
        'Authorization': 'Bearer YOUR_API_TOKEN'
      }
    });

    if (!response.ok) {
      throw new Error(\`HTTP error! status: \${response.status}\`);
    }

    const userData = await response.json();
    console.log('User Name:', userData.name);
    return userData;
  } catch (error) {
    console.error('API Request failed:', error.message);
  }
}
\`\`\`

##### 2. Creating an API Route in Node.js (Express Server)
\`\`\`javascript
import express from 'express';
const app = express();
app.use(express.json());

// GET API endpoint
app.get('/api/users/:id', (req, res) => {
  const userId = req.params.id;
  res.status(200).json({
    id: userId,
    name: 'Alex Founder',
    role: 'Tech Lead',
    status: 'active'
  });
});

app.listen(5000, () => console.log('API Server running on port 5000 🚀'));
\`\`\`

---

#### 🌐 Common API Architectures
| Architecture | Mechanism | Best Use Case |
| :--- | :--- | :--- |
| **REST** | Standard HTTP verbs + stateless URLs | Web apps, public APIs, mobile backends |
| **GraphQL** | Single endpoint, flexible client-defined query shape | Complex data trees, mobile apps optimizing payload size |
| **WebSocket** | Persistent bidirectional socket connection | Real-time chat, live notifications, live dashboards |
| **gRPC** | Protocol Buffers over HTTP/2 | High-throughput microservice-to-microservice communication |

Would you like to build a new API route, connect your frontend to a backend endpoint, or test authentication headers?`;
  }

  // 2. Java Programming
  if (cleanMsg.includes('java') && !cleanMsg.includes('javascript')) {
    return `### ☕ Complete Guide to Java Programming

**Java** is a class-based, object-oriented, strongly typed programming language designed with the philosophy of *"Write Once, Run Anywhere"* (WORA).

#### 1. Core Principles
* **JVM Architecture:** Java source code is compiled into bytecode (\`.class\`), which executes on the **Java Virtual Machine** (JVM) across Windows, Linux, and macOS.
* **Memory Management:** Automatic garbage collection prevents manual memory leaks.
* **Enterprise Grade:** Powers Android apps, high-throughput backend microservices (Spring Boot), and big data frameworks (Apache Spark, Kafka).

#### 2. Practical Modern Code Example (Java 21)
\`\`\`java
import java.util.List;
import java.util.ArrayList;

public class VentureService {
    private final String ventureName;
    private final List<String> features = new ArrayList<>();

    public VentureService(String ventureName) {
        this.ventureName = ventureName;
    }

    public void addFeature(String feature) {
        features.add(feature);
        System.out.println("✨ Registered feature: " + feature + " for " + ventureName);
    }

    public static void main(String[] args) {
        var service = new VentureService("Launchpad App");
        service.addFeature("Spring Boot Microservice");
        service.addFeature("PostgreSQL Connection Pool");
    }
}
\`\`\`

#### 3. Top Frameworks & Tools
* **Backends:** Spring Boot, Quarkus, Micronaut
* **Build Systems:** Maven, Gradle
* **Testing:** JUnit 5, Mockito, AssertJ

What specific Java application or architecture would you like to build?`;
  }

  // 3. Python Programming
  if (cleanMsg.includes('python')) {
    return `### 🐍 Complete Guide to Python Programming

**Python** is a high-level, interpreted, general-purpose programming language celebrated for its readable, expressive syntax and immense ecosystem.

#### 1. Why Python?
* **Clean & Readable:** Enforces clean structure via indentation, eliminating curly-brace clutter.
* **Massive Ecosystem:** Over 400,000+ packages on PyPI (\`pip\`) for web development, AI, automation, and data engineering.
* **Batteries Included:** Rich standard library covering file I/O, networking, math, concurrency, and JSON parsing.

#### 2. Practical Modern Code Example (Python 3.12)
\`\`\`python
from typing import List, Dict
import json

class VentureService:
    def __init__(self, name: str):
        self.name = name
        self.features: List[Dict[str, str]] = []

    def add_feature(self, title: str, priority: str = "P0") -> Dict[str, str]:
        feature = {"title": title, "priority": priority}
        self.features.append(feature)
        print(f"✨ Registered: {title} ({priority}) for {self.name}")
        return feature

# Run
app = VentureService("Launchpad")
app.add_feature("FastAPI Core")
\`\`\`

#### 3. Top Frameworks
* **Web APIs:** FastAPI, Django, Flask
* **AI & Data:** PyTorch, TensorFlow, Pandas, NumPy, LangChain

What Python project are you building?`;
  }

  // 4. JavaScript / TypeScript / Node.js
  if (cleanMsg.includes('javascript') || cleanMsg.includes('typescript') || cleanMsg.includes('js') || cleanMsg.includes('node') || cleanMsg.includes('npm')) {
    return `### ⚡ JavaScript & TypeScript Programming Guide

**JavaScript** is the foundational language of the modern web, running across browsers and backend runtimes via **Node.js** and **Bun**. **TypeScript** adds static type safety on top.

\`\`\`typescript
export async function fetchData<T>(url: string): Promise<T> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(\`HTTP error! status: \${response.status}\`);
  }
  return response.json() as Promise<T>;
}
\`\`\`

What specific JavaScript or TypeScript project are you building?`;
  }

  // 5. React / Next.js / Frontend
  if (cleanMsg.includes('react') || cleanMsg.includes('next.js') || cleanMsg.includes('nextjs') || cleanMsg.includes('hook') || cleanMsg.includes('usestate') || cleanMsg.includes('useeffect')) {
    return `### ⚛️ Modern React & Component Architecture

**React** is a declarative, component-based JavaScript library for building user interfaces with reusable stateful components and high-performance virtual DOM reconciliation.

#### Key Principles:
* **Functional Components & Hooks:** Modern React uses pure functions with hooks (\`useState\`, \`useEffect\`, \`useMemo\`, \`useCallback\`).
* **One-Way Data Flow:** State flows down through props; events flow up through callbacks.
* **Component Modularity:** Break large UI views into composable, isolated components.

\`\`\`jsx
import React, { useState, useEffect } from 'react';

export function DataViewer({ endpoint }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;
    fetch(endpoint)
      .then(res => res.json())
      .then(d => { if (isMounted) { setData(d); setLoading(false); } })
      .catch(err => console.error(err));
    return () => { isMounted = false; };
  }, [endpoint]);

  if (loading) return <div className="p-4 animate-pulse">Loading data...</div>;
  return <div className="p-4 rounded-xl border">{JSON.stringify(data)}</div>;
}
\`\`\`

Would you like to build a new React component, hook, or manage application state?`;
  }

  // 6. Docker & Containers
  if (cleanMsg.includes('docker') || cleanMsg.includes('container') || cleanMsg.includes('devops') || cleanMsg.includes('kubernetes')) {
    return `### 🐳 Docker & Containerization Essentials

**Docker** packages your application, runtime, and system dependencies into portable, isolated containers that run consistently across development, staging, and production environments.

\`\`\`dockerfile
FROM node:20-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production
COPY . .
EXPOSE 5000
CMD ["node", "src/server.js"]
\`\`\`

Would you like a \`docker-compose.yml\` setup?`;
  }

  // 7. SQL & Database
  if (cleanMsg.includes('sql') || cleanMsg.includes('database') || cleanMsg.includes('schema') || cleanMsg.includes('postgres') || cleanMsg.includes('supabase') || cleanMsg.includes('table')) {
    return `### 🗄️ Relational PostgreSQL & SQL Architecture

Relational databases like **PostgreSQL** provide ACID compliance, strong data integrity via foreign keys, and performant querying.

\`\`\`sql
-- Users Table
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    role TEXT DEFAULT 'founder',
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Index for high-velocity queries
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
\`\`\`

Would you like me to design a schema for your specific tables or write SQL migration queries?`;
  }

  // 8. General Dynamic Topic Answer
  return `### 💡 Comprehensive Guide: "${rawMsg}"

Here is an in-depth breakdown based on your question:

#### 1. Core Principles
When exploring **${rawMsg}**, the focus is understanding the foundational architecture, standard industry patterns, and practical execution.

#### 2. Best Practices
* **Modularity:** Keep components and modules decoupled and easy to test.
* **Reliability:** Validate inputs, handle failure states, and structure data cleanly.
* **Scalability:** Design for maintainability before optimizing prematurely.

#### 3. How Can I Assist You Next?
Tell me what specific area you'd like to dive into:
* 💻 Write or review code examples
* 🏗️ Step-by-step implementation guide
* 🔍 Real-world case studies and benchmarks`;
}

export function generateFounderGuidance(userMessage = '', sprintContext = {}) {
  const cleanMsg = (userMessage || '').toLowerCase().replace(/[!?.,;:]/g, ' ').replace(/\s+/g, ' ').trim();
  const greetingWords = ['hi', 'hii', 'hiii', 'hey', 'heyy', 'heya', 'hello', 'hola', 'yo', 'howdy', 'sup'];
  if (greetingWords.includes(cleanMsg) || greetingWords.some(w => cleanMsg.startsWith(w + ' '))) {
    return `Hii! 😊 👋 How are you doing?

What shall we work on today? 💙`;
  }
  return generateDomainKnowledgeResponse(userMessage, cleanMsg, sprintContext);
}

export default {
  chatWithAi,
  generateFounderGuidance,
  generateDomainKnowledgeResponse,
  extractCoreTopic,
  fetchWikipediaKnowledge,
};
