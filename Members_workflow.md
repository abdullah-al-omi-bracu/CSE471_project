# Member A — Feature Workflows

## 1. Entity Type Recommender

```text
User answers 4 questions
        ↓
entityController.js
        ↓
validateAnswers()
        ↓
recommend()
        ↓
Calculate scores
        ↓
LLC / C-Corp / Sole Proprietorship
        ↓
Show reason + comparison table
        ↓
User accepts or selects another type
        ↓
saveChoice()
        ↓
Form.js → MySQL
```

## 2. Clause Extraction

```text
PDF / DOCX Upload
       ↓
routes/contracts.js
       ↓
Multer (10 MB limit)
       ↓
clauseController.js
       ↓
Validate file
       ↓
Extract text
       ↓
geminiService.js
       ↓
extractClauses()
       ↓
Validate AI response
       ↓
Contract.js + Clause.js
       ↓
MySQL Transaction
       ↓
Display clauses
```

## 3. Red Flag Highlighting

```text
Extracted Clauses
       ↓
flagRisks()
       ↓
Gemini analyzes clauses
       ↓
Low / Medium / High
       ↓
getValidatedRisks()
       ↓
Clause.js
       ↓
Save risk_level + risk_reason
       ↓
Display badges and summary
```

## 4. Plain English Translation

```text
User clicks Plain English
        ↓
clause-toggle.js
        ↓
POST /clauses/:id/translate
        ↓
clauseController.translate()
        ↓
Check ownership
        ↓
Check existing translation
        ↓
If available → Return saved translation
        ↓
Otherwise → Gemini
        ↓
toPlainEnglish()
        ↓
Save in clauses.plain_text
        ↓
Display translation
```
