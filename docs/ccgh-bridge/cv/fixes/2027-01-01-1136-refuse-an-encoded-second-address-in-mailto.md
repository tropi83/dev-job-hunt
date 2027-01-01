---
title: Refuse a second address hidden in mailto
date: 2027-01-01
issue: null
pr: null
---

# Refuse a second address hidden in mailto

In the `url` of a CV, a `mailto:` link has to hold one address, with a single `@`: this is what the specification of the clickable links
says. The code only looked for an `@` written as it is. A second address could hide behind an encoded one, as in
`mailto:a@example.com%2Cb%40example.com`, where `%2C` is a comma and `%40` an `@`. A mail program that decodes it may write to both, and
nothing in the CV shows it.

The address is now checked once its ASCII characters are decoded, and it may hold neither a comma nor a semicolon, which separate two
addresses. A space and a line break are refused when they are encoded too, as they already were when written. The address itself goes
into the PDF as before: only the check reads the decoded form. A `+`, an accent and an encoded `%` or `?` stay accepted.

A contact whose text is an address followed by a comma no longer has a link by itself: until now, the comma was part of the address.
Its text does not change, and this is never an error.
