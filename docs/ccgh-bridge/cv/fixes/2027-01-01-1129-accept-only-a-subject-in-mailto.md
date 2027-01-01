---
title: Accept only a subject in mailto
date: 2027-01-01
issue: null
pr: null
---

# Accept only a subject in mailto

In the `url` of a CV, a `mailto:` link accepts one address, and a subject may follow. This is what the specification of the clickable
links says, but the code only looked at the address. Anything could follow it: `cc`, `bcc`, `to` or `body` were accepted and written in the
PDF. A recruiter who clicks on such a link could send a copy to somebody else, and nothing in the CV shows it.

After the address, only one `subject` is now accepted, in any capitals. Everything else is refused with `cv-invalid` and the path of the
field, as for any other address: another field, a second subject, and what follows a `#`. A subject that holds an encoded line break
(`%0D` or `%0A`) is refused too, because a mail program could read what comes after it as another field.

A CV whose `mailto:` link holds one of these no longer makes a PDF until its `url` is corrected. The link that a contact has by itself
never held anything after the address, so it does not change.
