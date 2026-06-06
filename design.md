# AI Tutor - Interface Design Document

## 1. Design Philosophy
The AI Tutor app is designed as a **distraction-free digital study room** for Bangladeshi students. The interface prioritizes focus, clarity, and ease of use, with all content and interactions in Bangla. The design follows iOS Human Interface Guidelines for a professional, first-party app feel.

## 2. Screen List

### 2.1 Home Screen (Dashboard)
**Purpose**: Central hub showing study status, quick access to features, and motivational elements.

**Content**:
- Welcome message in Bangla (e.g., "আপনার পড়াশোনার জন্য প্রস্তুত?")
- Quick action buttons: "নতুন প্রশ্ন জিজ্ঞাসা করুন" (Ask Question), "বই দেখুন" (View Books), "ফোকাস মোড" (Focus Mode)
- Today's study progress indicator (if enabled)
- Recent books/subjects accessed
- Motivational quote in Bangla

**Layout**: Vertical scroll, card-based design with generous spacing.

### 2.2 Book List Screen
**Purpose**: Display all NCTB books organized by class and subject.

**Content**:
- Class filter tabs (Class 6, 7, 8, 9, 10, 11, 12)
- Subject cards for each class (Bengali, English, Math, Science, etc.)
- Book list with checkmarks for completed books
- Search/filter functionality

**Layout**: Horizontal tabs, vertical scrolling list of subject cards.

### 2.3 AI Chat Screen (Main Interaction)
**Purpose**: Primary interface for student-AI interaction.

**Content**:
- Chat history (messages from student and AI tutor)
- Input field at bottom with send button
- Subject/context selector (optional, to help AI understand the topic)
- Typing indicator when AI is responding

**Layout**: Chat bubble interface, message history scrolls upward, input sticky at bottom.

### 2.4 Focus Mode (Digital Study Room)
**Purpose**: Distraction-free study environment with timer and ambient elements.

**Content**:
- Large, centered Pomodoro timer (25 min study, 5 min break)
- Current subject/topic being studied
- Minimal chat interface (compact mode)
- Ambient background (subtle gradient or pattern)
- Motivational text

**Layout**: Full-screen immersive experience, minimal UI chrome.

### 2.5 Settings Screen
**Purpose**: Configuration and personalization.

**Content**:
- API Key input (Google Gemini, OpenAI, etc.)
- Language selection (Bangla/English)
- Theme selection (Light/Dark)
- About app
- Help/FAQ

**Layout**: Vertical list of settings sections.

### 2.6 Subject Detail Screen
**Purpose**: Show all topics within a subject with AI assistance.

**Content**:
- Subject name and class
- List of topics/chapters
- AI tutor ready to answer questions on this subject
- Quick link to chat

**Layout**: Vertical list with expandable sections.

## 3. Primary Content and Functionality

### 3.1 NCTB Book List
- Pre-populated with NCTB 2024 curriculum books for Classes 6-12
- Subjects: Bengali, English, Mathematics, Science, History & Social Science, Digital Technology, Life & Livelihood, Health Protection, Arts & Culture, Wellbeing, Religious Education
- Students can mark books as "reading" or "completed"
- Persistent storage using AsyncStorage

### 3.2 AI Chat Interaction
- Students ask questions in Bangla or English
- AI responds in clear Bangla with explanations
- Context-aware responses based on selected subject/book
- No off-topic responses (e.g., no entertainment, social media, etc.)

### 3.3 Pomodoro Timer (Focus Mode)
- 25-minute study sessions with 5-minute breaks
- Haptic feedback and notification when timer ends
- Session counter to track study streaks
- Optional ambient sound during study

### 3.4 API Key Management
- Simple input form to add/edit API keys
- Support for Google Gemini and OpenAI APIs
- Keys stored locally in secure storage (Expo SecureStore)
- Clear instructions on how to obtain free API keys

## 4. Key User Flows

### 4.1 First-Time Setup Flow
1. Student opens app
2. Sees welcome screen with setup instructions
3. Navigates to Settings
4. Inputs API key (with link to get free key)
5. Selects class and preferred subjects
6. Returns to home screen

### 4.2 Asking a Question Flow
1. Student taps "Ask Question" on home or navigates to Chat
2. Selects subject/book (optional)
3. Types question in Bangla
4. Taps send
5. AI responds with detailed explanation in Bangla
6. Student can ask follow-up questions

### 4.3 Focus Mode Flow
1. Student selects subject to study
2. Taps "Focus Mode"
3. Enters immersive study room with timer
4. Timer counts down 25 minutes
5. Break notification appears
6. Student can continue or exit
7. Study session logged

### 4.4 Book Management Flow
1. Student navigates to Book List
2. Selects class
3. Browses subjects
4. Marks book as "reading" or "completed"
5. Can tap book to see related AI chat context

## 5. Color Choices

The app uses a professional, calming color palette inspired by Bangladeshi educational aesthetics:

- **Primary Color**: Deep Blue (#0052CC) - Trust, focus, professionalism
- **Secondary Color**: Teal (#00A86B) - Growth, learning, energy
- **Background**: Off-white (#F8F9FA) - Light, clean, non-distracting
- **Text Foreground**: Dark Gray (#1A1A1A) - High contrast, readability
- **Accent (Success)**: Green (#22C55E) - Positive feedback, completion
- **Accent (Warning)**: Amber (#F59E0B) - Alerts, important info
- **Accent (Error)**: Red (#EF4444) - Errors, issues
- **Surface**: White (#FFFFFF) - Cards, elevated elements
- **Border**: Light Gray (#E5E7EB) - Subtle dividers

**Dark Mode**: Inverted palette with dark background (#151718) and light text (#ECEDEE).

## 6. Typography

- **Headings**: Bold, 24-28px, Dark Gray
- **Body Text**: Regular, 16px, Dark Gray
- **Labels**: Medium, 14px, Muted Gray
- **Bangla Font**: System Bangla font (native support on Android/iOS)

## 7. Spacing and Layout

- **Padding**: 16px standard, 24px for major sections
- **Gap between elements**: 12-16px
- **Card radius**: 12px (subtle, not aggressive)
- **Safe area**: Respected on all screens

## 8. Interaction Patterns

- **Buttons**: Tap feedback with scale (0.97) and haptic
- **Cards**: Opacity change on tap (0.7)
- **Input fields**: Clear focus state with border highlight
- **Loading**: Spinner or skeleton loader
- **Errors**: Toast notification at bottom with error icon

## 9. Accessibility

- **Contrast**: All text meets WCAG AA standards (4.5:1 minimum)
- **Text Size**: Minimum 16px for body text
- **Touch Targets**: Minimum 44px for interactive elements
- **Bangla Support**: Full Unicode support for Bangla script
