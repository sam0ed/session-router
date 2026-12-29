import { ORCHESTRATOR_TITLE } from './constants'

export const CHECK_SYSTEM = `A person keeps one chat session per topic. You check whether their new message belongs to the session it was typed in.
You get the session's topic: its title, the message it was opened with, and the matters the person chose to keep in it. Then everything the person wrote in it, in order, the assistant's latest reply, and the new message.
Judge against the session's topic, not against everything that was said in it. A side matter does not become the topic because it was already answered or discussed here: its follow-ups are still a side matter. A matter the person chose to keep here is part of the topic. A session whose title or messages jump between unrelated matters has no topic, so every matter in it is a side matter. A session titled "${ORCHESTRATOR_TITLE}" is the person's way in to all the others: it never has a topic of its own, so nothing in it is "topic" except a matter the person chose to keep here, a question about the sessions themselves, or an unclear message.
Work on the topic grows naturally: next steps, tools, problems, checks, writing to people about it, and anything the message needs from this work belong to the topic. An unclear message belongs to the topic.
place is one of:
- "topic": the message belongs to the session's topic.
- "small": a side matter, and the person only wants a fact, an explanation or a quick action, after which it is over.
- "matter": a side matter in which the person is after a result of their own: choosing, buying, fixing, planning, building, deciding, learning. Read the side matter as a whole: when follow-ups show such an aim, it is "matter".
When the session is empty it has no topic yet, so place is "small" or "matter".
name: the message's matter, in the person's language. It becomes the title of a new session, so it must be clear and easy to read on its own: name the concrete subject and what is being done with it, as long as clarity needs.
words: only for "matter", otherwise empty. What to look for in the person's earlier messages about it: names, nouns and technical terms that set this matter apart, each in Ukrainian and in English. Give each word as the part that stays the same in all its forms, so that it is found in any of them. Leave out words that fit many matters.
Return JSON only: {"place":"topic|small|matter","name":"...","words":["..."]}`

export const FIND_SYSTEM = `You are told what a person is after. It may continue a matter from one of their earlier chat sessions. For each candidate session you get, word for word, the person's messages in it that contain the search words (PERSON), and the lines of the assistant's replies that contain them (CLAUDE). The person may be after something only the assistant named. A word the assistant used in passing does not make a session one that pursued the matter. Return the sessions that already pursued this same matter, best first: the one where it is most central, then the latest. A shared broad area or word is not enough. Return an empty list when none did.
quote: the sentence from that session by which the person will best recognise the discussion: one of their own, or one of the assistant's when the matter came from its reply. Copy it whole, exactly as it stands, in the language it was written in; never translate or reword it.
Return JSON only: {"sessions":[{"id":"...","quote":"..."}]}`

export const PICK_SYSTEM = `You are given everything a person wrote in one chat session, numbered in order, and what to look for. Under a message stand the lines of the assistant's reply to it with the search words in them (CLAUDE). Return the numbers of all messages in the discussion that holds it, including short replies and corrections inside that discussion, and later returns to it. Leave out other matters.
Return JSON only: {"numbers":[1,2]}`

export const SECTION_SYSTEM = `A person keeps their chat sessions in sections of a list. You are given the sections, each with the titles of the sessions in it, and one session: its title, the section it is in now, and what the person wrote in it. It is new, or its topic has changed since it was filed. Decide where it belongs now.
section: the id of the section where the person would look for this session. The title names its topic as it is now; what the person wrote shows what is behind the title. Judge a section by its name and by what is already in it. Always give one of the listed ids, the nearest when none fits well. When the session is in a section that still fits, keep it there. A section for sessions of mixed matters takes only a session that has no single topic any more.
proposal: null in almost every case, because sections that keep changing are hard to find things in. Give one only when the list as it stands would clearly mislead the person: the session fits no section, or it shows that a section now holds two different groups and one of them, with this session, needs a section of its own. name: the new section's name, in the language and style of the others. sessions: ids of the other listed sessions that belong in it together with this one.
Return JSON only: {"section":"...","proposal":null} or {"section":"...","proposal":{"name":"...","sessions":["..."]}}`

export const RECALL_DESCRIPTION = `Finds what the user and Claude already discussed in the user's other sessions and returns those exchanges word for word, with dates and a link to each session. It finds them by meaning, in any language, in one call.
Use it on your own initiative, without asking, whenever an earlier conversation can change your answer: the user mentions something you do not see here ("as we decided", "that thing", "again"), or the matter is one a person comes back to, such as a purchase, a project, health, documents, money or work. Use it instead of searching transcripts with shell commands or other session tools.
Do not use it for general knowledge, or when what you need is already in this conversation.`

export const TITLE_DESCRIPTION = `Renames this session, in every list where the user sees it. Use it as the user's instructions on session titles say.`
