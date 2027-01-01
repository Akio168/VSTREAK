# Assistant: memory

Status: approved by the owner on 2 January 2027. The new screens need their own mockup approval.

## 1. Three layers

| Layer | What it holds | Where |
|---|---|---|
| This chat | The last 40 messages | In memory on the phone, as today. Not stored |
| Your records | Workouts, personal records, body stats, meals | Looked up by read tools when needed |
| Lasting facts | Short things the person said that stay true ("bad left knee") | A new table |

There is no vector database: the facts are few enough to send with every request.

## 2. Record lookups

Gym and Food each provide read tools only: recent workouts, personal records, body stats, recent meals. At most 50 rows, like the other reads. Each module gets a Settings switch like Money and Tasks, and the privacy notice lists it.

## 3. Lasting facts

- Table `assistant_facts`: client-generated id, `user_id`, the text (at most 200 characters), created and deleted times. Row-level security, explicit grants, removed with the account. Written through the offline queue.
- At most 50 facts for a person. When full, the assistant says so and saves nothing.
- `remember` saves one fact and shows it on a card with Undo. `forget` asks first. Both count as writes.
- Only what the person says about themselves is saved, never anything read from a tool result.
- The app sends the facts with each request in an optional `facts` field. The server puts them in the prompt as information, not instructions.
- Settings lists them, with delete for each and for all, and a switch that stops both saving and sending.
- The privacy notice says that saved facts, which can include health details, are sent to DeepSeek.

## 4. Advice

Gym and diet answers are general guidance, not medical advice. No extreme diets. Pain or injury points to a professional.

## 5. Order

This comes after the text connection and before voice: connection, record lookups and facts, mic and read-aloud, "Hey Streak", polish.
