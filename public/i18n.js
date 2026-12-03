// English (EN) and Turkish (TR) text for the interface, keyed by the French text used in app.js.
// t("French") in app.js returns the entry here when the app is in English or Turkish (and the
// French itself when it's missing). "{name}"-style placeholders must appear in every language.
// Plurals have one entry per form, see tn() in app.js. Turkish only uses the singular entry
// (the noun stays singular after a number); the plural entry carries the same text.
// Both maps must have the same keys.

export const EN = {
  // language switch, errors, dates
  "Langue": "Language",
  "Impossible de joindre le serveur. Vérifiez votre connexion, ou désactivez votre bloqueur de pubs pour ce site.":
    "Can't reach the server. Check your connection, or turn off your ad blocker for this site.",
  "Impossible de joindre le serveur. Vérifiez votre connexion.": "Can't reach the server. Check your connection.",
  "Erreur ({status})": "Error ({status})",
  "C'est aujourd'hui": "It's today",
  "Demain !": "Tomorrow!",
  "J-{n}": "In {n} days",
  "C'était hier": "That was yesterday",
  "C'était il y a {n} jours": "That was {n} days ago",
  "à l'instant": "just now",
  "il y a {n} min": "{n} min ago",

  // event form (create and edit)
  "Thème / dress code": "Theme / dress code",
  "(facultatif)": "(optional)",
  "Années 80, tout en blanc…": "80s, all white…",
  "Playlist": "Playlist",
  "Lien de la playlist Spotify": "Spotify playlist link",
  "Astuce : dans Spotify, ouvrez la playlist → ⋯ → <em>Inviter des collaborateurs</em> et collez ce lien, pour que les invités puissent ajouter des chansons.":
    "Tip: in Spotify, open the playlist → ⋯ → <em>Invite collaborators</em> and paste that link here, so guests can add songs.",
  "Message pour les invités": "Message for guests",
  "Ajoutez vos chansons préférées": "Add your favorite songs",
  "Date": "Date",
  "Heure": "Time",
  "Adresse": "Address",
  "Rue, ville": "Street, city",
  "Détails": "Details",
  "Apportez une bouteille, déguisements bienvenus…": "Bring a bottle, costumes welcome…",
  "Votre prénom": "Your name",
  "Pour que les invités sachent qui reçoit": "So guests know who's hosting",
  "Titre": "Title",

  // home
  "Mes événements": "My events",
  "Organisez une soirée": "Throw a party",
  "Créez un événement, partagez un lien. Les invités rejoignent avec leur prénom, sans appli ni compte.":
    "Create an event, share a link. Guests join with their name, no app or account needed.",
  "C'est quoi l'occasion ?": "What's the occasion?",
  "Soirée d'anniversaire": "Birthday party",
  "Créer l'événement et obtenir le lien": "Create the event and get the link",

  // my events
  "Événement sans titre": "Untitled event",
  "Créer un événement": "Create an event",
  "Les événements que vous avez ouverts dans ce navigateur.": "Events you've opened in this browser.",
  "Hors ligne : liste enregistrée sur cet appareil.": "Offline: list saved on this device.",
  "J'organise": "Hosting",
  "Aucun pour l'instant. <a href=\"/\">Créez un événement</a> !": "None yet. <a href=\"/\">Create an event</a>!",
  "Je suis invité·e": "Invited",
  "Quand quelqu'un vous envoie un lien et que vous le rejoignez, il apparaîtra ici.":
    "When someone sends you a link and you join, it will show up here.",
  "{n} vient": "{n} going",
  "{n} viennent": "{n} going",

  // join
  "Cet événement n'existe pas (ou le lien est incomplet).": "This event doesn't exist (or the link is incomplete).",
  "{name} vous invitent à": "{name} invite you to",
  "{name} vous invite à": "{name} invites you to",
  "Vous êtes invité·e à": "You're invited to",
  "Cette soirée est passée.": "This party is over.",
  "Seuls les invités qui s'étaient inscrits peuvent encore ouvrir la page. Ouvrez votre lien personnel, ou le lien depuis le téléphone ou le navigateur que vous aviez utilisé. Sinon, demandez à l'organisateur.":
    "Only guests who had joined can still open the page. Open your personal link, or the link on the phone or browser you used before. Otherwise, ask the host.",
  "Les inscriptions sont fermées.": "Joining is closed.",
  "L'organisateur a fermé l'événement aux nouveaux invités. Déjà inscrit·e ? Ouvrez votre lien personnel, ou le lien depuis le téléphone ou le navigateur que vous aviez utilisé.":
    "The organizer has closed the event to new guests. Already joined? Open your personal link, or the link on the phone or browser you used before.",
  "{n} personne vient déjà": "{n} person is already going",
  "{n} personnes viennent déjà": "{n} people are already going",
  "Comment vous appelez-vous ?": "What's your name?",
  "Rejoindre la soirée": "Join the party",
  "Pas besoin de compte. Ce navigateur se souviendra de vous.": "No account needed. This browser will remember you.",

  // RSVP and plus-ones
  "Vous venez&nbsp;?": "Coming?",
  "Vous venez ?": "Coming?",
  "Je viens": "I'm coming",
  "Peut-être": "Maybe",
  "Je ne peux pas": "Can't make it",
  "Oui": "Yes",
  "Non": "No",
  "Votre réponse : <strong>{answer}</strong>": "Your answer: <strong>{answer}</strong>",
  "Répondez en un geste, vous pourrez changer d'avis.": "One tap to answer, you can change your mind later.",
  "Votre réponse": "Your answer",
  " et ": " and ",
  "{n} autre personne": "{n} other person",
  "{n} autre personnes": "{n} other people",
  "{n} personne": "{n} person",
  "{n} personnes": "{n} people",
  "Avec {n} personne": "Bringing {n} person",
  "Avec {n} personnes": "Bringing {n} people",
  "Avec quelqu'un&nbsp;?": "Bringing someone?",
  "Nombre d'accompagnants": "Number of plus-ones",
  "Une personne de moins": "One person less",
  "Une personne de plus": "One more person",
  "Modifier": "Edit",
  "Prénoms facultatifs": "Names optional",
  "Ajouter": "Add",
  "Jusqu'à {n} accompagnant par invité.": "Up to {n} plus-one per guest.",
  "Jusqu'à {n} accompagnants par invité.": "Up to {n} plus-ones per guest.",
  "L'hôte limite maintenant à +{n} par invité.": "The host now allows +{n} per guest.",
  "L'hôte limite maintenant à aucun accompagnant par invité.": "The host no longer allows plus-ones.",
  "Qui vient avec vous&nbsp;?": "Who's coming with you?",
  "Les prénoms sont facultatifs : ils apparaîtront dans la liste des invités.": "Names are optional: they'll show up in the guest list.",
  "Prénom de la personne {n}": "Name of person {n}",
  "Retirer la personne {n}": "Remove person {n}",
  "Ajouter une personne": "Add a person",
  "Aucun": "None",
  "Sans limite": "No limit",

  // common buttons
  "Enregistrer": "Save",
  "Enregistré": "Saved",
  "Annuler": "Cancel",
  "Fermer": "Close",
  "Supprimer": "Delete",
  "Retirer": "Remove",
  "Voir les commentaires plus anciens": "See older comments",
  "Chargement…": "Loading…",
  "Retirer « {title} » de la playlist": "Remove “{title}” from the playlist",
  "Retirer « {title} » de la playlist ?": "Remove “{title}” from the playlist?",
  "Retirée de la playlist": "Removed from the playlist",
  "Copier": "Copy",

  // event page
  "Salut {name}": "Hi {name}",
  "Notifications": "Notifications",
  "Votre événement est en ligne&nbsp;!": "Your event is live!",
  "Invitez du monde": "Invite people",
  "Toute personne ayant ce lien peut rejoindre.": "Anyone with this link can join.",
  "Événement fermé aux nouveaux invités : ce lien n'ouvre plus la page qu'aux personnes déjà inscrites.":
    "Event closed to new guests: this link now only opens the page for people who already joined.",
  "Fermer l'événement aux nouveaux invités": "Close the event to new guests",
  "Les personnes déjà inscrites gardent l'accès. Le lien ne permet plus de rejoindre.": "People who already joined keep access. The link no longer lets anyone join.",
  "L'événement est fermé aux nouveaux invités": "The event is closed to new guests",
  "L'événement est rouvert aux nouveaux invités": "The event is open to new guests again",
  "Partager…": "Share…",
  "Lien copié": "Link copied",
  "Itinéraire": "Directions",
  "Modifier les détails": "Edit details",
  "Changer mon prénom": "Change my name",
  "Mon lien personnel": "My personal link",
  "Ce lien ouvre cet événement en tant que vous sur un autre téléphone ou navigateur.": "This link opens this event as you on another phone or browser.",
  "Gardez-le pour vous : toute personne qui l'a peut agir à votre place.": "Keep it to yourself: anyone who has it can act as you.",
  "Lien personnel copié": "Personal link copied",
  "Vous êtes connecté·e en tant que {name}": "You're signed in as {name}",
  "Ce lien personnel ne fonctionne plus.": "This personal link no longer works.",
  "Ce navigateur est déjà dans cet événement en tant que {current}. Continuer en tant que {name} ?": "This browser is already in this event as {current}. Continue as {name}?",
  "Vous êtes encore dans l'événement sur un autre téléphone ou navigateur ? Ouvrez ici votre lien personnel.": "Still in the event on another phone or browser? Open your personal link here.",

  // guests
  "Invités": "Guests",
  "Viennent": "Going",
  "Ne viennent pas": "Not going",
  "Pas encore répondu": "No answer yet",
  "vous": "you",
  "hôte": "host",
  " (hôte)": " (host)",
  "Vient avec {name}": "Coming with {name}",
  "avec {name}": "with {name}",
  "{n} personne avec {name}": "{n} person with {name}",
  "{n} personnes avec {name}": "{n} people with {name}",
  "Accompagnants par invité": "Plus-ones per guest",
  "Réglage enregistré": "Setting saved",
  "Les invités viennent seuls": "Guests come on their own",
  "Touchez un invité pour en faire un co-hôte, ou pour retirer un doublon.": "Tap a guest to make them a co-host, or to remove a duplicate.",
  "Retirer des hôtes": "Remove as host",
  "Faire co-hôte": "Make co-host",
  "Doublon ?": "Duplicate?",
  "Si {name} est la même personne qu'un autre invité, fusionnez : ses commentaires, réactions, chansons, photos et sa réponse passent sur l'autre, et son lien continue de marcher.":
    "If {name} is the same person as another guest, merge them: their comments, reactions, songs, photos and answer move over, and their link keeps working.",
  "Fusionner avec": "Merge with",
  "Fusionner avec…": "Merge with…",
  "Fusionner": "Merge",
  "Retirer {name} de l'événement": "Remove {name} from the event",
  "Faire de {name} un co-hôte ? Il pourra modifier l'événement, les couleurs et la playlist.":
    "Make {name} a co-host? They'll be able to edit the event, the colors and the playlist.",
  "Retirer {name} des hôtes ?": "Remove {name} as host?",
  "{name} est co-hôte": "{name} is now a co-host",
  "{name} n'est plus hôte": "{name} is no longer a host",
  "Choisissez avec qui fusionner": "Choose who to merge with",
  "Fusionner {name} dans {into} ? {name} disparaît de la liste.": "Merge {name} into {into}? {name} will disappear from the list.",
  "{name} fusionné avec {into}": "{name} merged with {into}",
  "Retirer {name} ? Ses commentaires, réactions, chansons et photos ajoutées seront supprimés. Il ne pourra plus rejoindre depuis le même navigateur.":
    "Remove {name}? Their comments, reactions, songs and photos will be deleted. They won't be able to join again from the same browser.",
  "{name} a créé l'événement : il reste hôte et ne peut pas être retiré.": "{name} created the event: they stay a host and can't be removed.",
  "Vous ne faites plus partie de cet événement.": "You're no longer part of this event.",
  "L'organisateur vous a retiré de la liste des invités. Contactez-le si c'est une erreur.": "The organizer removed you from the guest list. Get in touch with them if this is a mistake.",
  "{name} a été retiré": "{name} was removed",

  // music
  "Ouvrir dans Spotify": "Open in Spotify",
  "Ouvrir la playlist": "Open the playlist",
  "Connecté à Spotify ({account})": "Connected to Spotify ({account})",
  "Déconnecter": "Disconnect",
  "Connectez votre compte Spotify pour que les invités ajoutent des chansons directement ici, même sans Spotify.":
    "Connect your Spotify account so guests can add songs right here, even without Spotify.",
  "Connecter Spotify": "Connect Spotify",
  "Ajout de chansons depuis l'appli : les clés Spotify ne sont pas encore configurées sur le serveur (visible par l'hôte seulement).":
    "Adding songs from the app: the Spotify keys aren't set up on the server yet (only the host sees this).",
  "ou": "or",
  "collez le lien d'une playlist": "paste a playlist link",
  "Ajoutez une playlist Spotify pour que les invités puissent l'écouter et y ajouter leurs chansons.":
    "Add a Spotify playlist so guests can listen and add their songs.",
  "Ajouter une playlist": "Add a playlist",
  "Ajouter une chanson : titre ou artiste": "Add a song: title or artist",
  "Playlist Spotify": "Spotify playlist",
  "Ajoutées par les invités": "Added by guests",
  "par {name}": "by {name}",
  "Déconnecter Spotify ? Les invités ne pourront plus ajouter de chansons depuis l'appli.":
    "Disconnect Spotify? Guests won't be able to add songs from the app anymore.",
  "Déjà ajoutée": "Already added",
  "Aucun résultat": "No results",
  "Ajoutée à la playlist": "Added to the playlist",
  "Spotify est connecté. Les invités peuvent ajouter des chansons.": "Spotify is connected. Guests can add songs.",
  "Connexion Spotify annulée.": "Spotify connection cancelled.",
  "Ce compte Spotify ne peut pas modifier la playlist de l'événement. Connectez le compte propriétaire, ou retirez le lien pour en créer une nouvelle.":
    "This Spotify account can't edit the event's playlist. Connect the account that owns it, or remove the link to create a new one.",
  "Ce compte Spotify n'est pas autorisé par l'appli Spotify (User Management).":
    "This Spotify account isn't allowed by the Spotify app (User Management).",
  "La connexion à Spotify a échoué, réessayez.": "Connecting to Spotify failed, try again.",
  "La connexion à Spotify a expiré, réessayez.": "The Spotify connection expired, try again.",

  // photos
  "Photos": "Photos",
  "Photo": "Photo",
  "L'album photo n'est pas encore activé sur le serveur (visible par l'hôte seulement).":
    "The photo album isn't enabled on the server yet (only the host sees this).",
  "Ajouter des photos": "Add photos",
  "L'album ouvre le jour de la fête ({day}). Revenez avec vos plus belles photos !":
    "The album opens on the day of the party ({day}). Come back with your best shots!",
  "Photo de {name}": "Photo by {name}",
  "Pas encore de photos. Soyez le premier ou la première ! Elles restent ici, à part des commentaires.":
    "No photos yet. Be the first! They stay here, separate from the comments.",
  "Ouvrir l'album aux invités seulement le jour de la fête": "Only open the album to guests on the day of the party",
  "L'album ouvrira le jour de la fête": "The album will open on the day of the party",
  "L'album est ouvert à tous": "The album is open to everyone",
  "Envoi…": "Uploading…",
  "Envoi {i}/{total}…": "Uploading {i}/{total}…",
  "{file} : format non pris en charge": "{file}: unsupported format",
  "{n} photo ajoutée": "{n} photo added",
  "{n} photos ajoutées": "{n} photos added",
  " (+{n} autre)": " (+{n} more)",
  " (+{n} autres)": " (+{n} more)",
  "Photo précédente": "Previous photo",
  "Photo suivante": "Next photo",
  "Supprimer votre photo ?": "Delete your photo?",
  "Supprimer la photo de {name} ?": "Delete {name}'s photo?",
  "Photo supprimée": "Photo deleted",
  "Impossible de lire cette image": "Can't read this image",

  // comments
  "Commentaires": "Comments",
  "Appui long sur un message pour réagir · glissez-le vers la droite pour répondre": "Long-press a message to react · swipe it right to reply",
  "Survolez un message et cliquez sur ⋯ (ou clic droit) pour réagir ou répondre": "Hover a message and click ⋯ (or right-click) to react or reply",
  "Votre commentaire": "Your comment",
  "Écrivez un mot… (@ pour taguer quelqu'un)": "Write something… (@ to tag someone)",
  "Ajouter un emoji": "Add an emoji",
  "Emojis": "Emojis",
  "Ajouter un GIF": "Add a GIF",
  "GIFs": "GIFs",
  "Taguer quelqu'un": "Tag someone",
  "Ajouter une photo ou un GIF": "Add a photo or GIF",
  "Photo ou GIF du téléphone": "Photo or GIF from your phone",
  "Envoyer": "Send",
  "Chercher un GIF (danse, champagne, fête…)": "Search GIFs (dance, champagne, party…)",
  "Touchez un GIF pour l'envoyer · Powered by GIPHY": "Tap a GIF to send it · Powered by GIPHY",
  "a réagi {emoji} à votre commentaire": "reacted {emoji} to your comment",
  "a répondu à votre commentaire": "replied to your comment",
  "vous a tagué·e": "tagged you",
  " : « {text} »": ": “{text}”",
  "Rien pour l'instant. Quand quelqu'un aime votre commentaire ou vous tague avec @{name}, ça s'affichera ici.":
    "Nothing yet. When someone likes your comment or tags you with @{name}, it'll show up here.",
  "Épinglé": "Pinned",
  "Vous": "You",
  "Message supprimé": "Message deleted",
  "modifié": "edited",
  "Options du message": "Message options",
  "Options": "Options",
  "Pas encore de commentaires. Lancez-vous !": "No comments yet. Go ahead!",
  "Réponse à <strong>{name}</strong>": "Replying to <strong>{name}</strong>",
  "Annuler la réponse": "Cancel reply",
  "Modification de votre commentaire": "Editing your comment",
  "Annuler la modification": "Cancel editing",
  "Plus d'emojis": "More emojis",
  "Répondre": "Reply",
  "Désépingler": "Unpin",
  "Épingler en haut": "Pin to top",
  "Copier le texte": "Copy text",
  "Texte copié": "Text copied",
  "Message épinglé en haut des commentaires": "Message pinned to the top of the comments",
  "Message désépinglé": "Message unpinned",
  "Supprimer ce message ?": "Delete this message?",
  "Recherche…": "Searching…",
  "Aucun GIF trouvé.": "No GIFs found.",
  "Les photos ne sont pas encore activées sur ce site": "Photos aren't enabled on this site yet",
  "Ce fichier n'est pas une image": "This file isn't an image",
  "{n} images maximum par commentaire": "{n} images max per comment",
  "Ce clavier n'envoie pas encore d'images à ce site : utilisez le bouton photo":
    "This keyboard can't send images to this site yet: use the photo button",

  // host: colors, background, card styles
  "Couleurs": "Colors",
  "Thèmes": "Themes",
  "Personnaliser": "Customize",
  "Boutons et liens": "Buttons and links",
  "Fond de la page": "Page background",
  "Cartes": "Cards",
  "Assortir": "Match",
  "Fond de la page assorti à la photo": "Page background matched to the photo",
  "Couleurs mises à jour": "Colors updated",
  "Changer le fond": "Change background",
  "Ajouter un fond": "Add a background",
  "Retirer l'image de fond": "Remove background picture",
  "Retirer l'image de fond ?": "Remove the background picture?",
  "Image de fond mise à jour": "Background picture updated",
  "Image de fond retirée": "Background picture removed",
  "Cette image est trop lourde, essayez-en une autre.": "This image is too large, try another one.",
  "Style et disposition : {name}": "Style and layout: {name}",
  "Style et disposition": "Style and layout",
  "Style enregistré": "Style saved",
  "Texte": "Text",
  "Police : {what}": "Font: {what}",
  "Police par défaut": "Default font",
  "Couleur : {what}": "Color: {what}",
  "Couleur par défaut": "Default color",
  "Auto": "Auto",
  "Taille": "Size",
  "Largeur de la carte": "Card width",
  "Pleine": "Full",
  "Moitié": "Half",
  "Monter la carte": "Move card up",
  "Monter": "Up",
  "Descendre la carte": "Move card down",
  "Descendre": "Down",
  "Mettez aussi la carte juste au-dessus ou en dessous en « Moitié » pour les placer côte à côte. Seule, elle reprend toute la largeur pour les invités.":
    "Also set the card just above or below to “Half” to put them side by side. On its own, it stays full width for guests.",
  "Réinitialiser cette carte": "Reset this card",

  // theme names (COLORS)
  "Nuit blanche": "White Night",
  "Violet": "Violet",
  "Minuit": "Midnight",
  "Bleu vif": "Bright blue",
  "Vert": "Green",
  "Rose": "Pink",
  "Rouge": "Red",
  "Orange": "Orange",
  "Nuit": "Night",
  "Disco": "Disco",
  "Forêt": "Forest",

  // fonts (FONTS): only the description changes
  "Bricolage (moderne)": "Bricolage (modern)",
  "Classique": "Classic",
  "Playfair (élégant)": "Playfair (elegant)",
  "Abril (magazine)": "Abril (magazine)",
  "Limelight (art déco)": "Limelight (art deco)",
  "Bebas (affiche)": "Bebas (poster)",
  "Poppins (rond)": "Poppins (rounded)",
  "Space Mono (machine à écrire)": "Space Mono (typewriter)",
  "Pacifico (rétro)": "Pacifico (retro)",
  "Lobster (bistrot)": "Lobster (bistro)",
  "Dancing Script (manuscrit)": "Dancing Script (handwritten)",
  "Caveat (feutre)": "Caveat (marker)",

  // cards (CARDS)
  "En-tête (titre, date)": "Header (title, date)",
  "Adresse et description": "Address and description",

  // edit page
  "Retour": "Back",
  "Modifier l'événement": "Edit the event",
  "Supprimer l'événement": "Delete the event",
  "L'événement disparaît pour tout le monde : invités, réponses, commentaires et fond. La playlist Spotify, elle, reste sur Spotify. C'est définitif.":
    "The event disappears for everyone: guests, answers, comments and background. The Spotify playlist stays on Spotify. This can't be undone.",
  "Supprimer « {title} »": "Delete “{title}”",
  "Supprimer « {title} » pour tout le monde ?": "Delete “{title}” for everyone?",
  "{n} invité perdra l'accès.": "{n} guest will lose access.",
  "{n} invités perdront l'accès.": "{n} guests will lose access.",
  "Cette action est définitive.": "This can't be undone.",
  "Événement supprimé": "Event deleted",

  // add to calendar
  "Ajouter au calendrier": "Add to calendar",
  "Calendrier du téléphone": "Phone calendar",
  "Apple, Outlook, Samsung… : ouvre ou télécharge un fichier .ics.": "Apple, Outlook, Samsung…: opens or downloads an .ics file.",
  "Google Agenda": "Google Calendar",
  "L'heure de fin n'est pas connue : {n} heures sont prévues, à ajuster dans votre calendrier.":
    "The end time isn't known: {n} hours are set aside, adjust it in your calendar.",
  // "who brings what" list
  "Qui apporte quoi ?": "Who's bringing what?",
  "{taken} sur {total} pris": "{taken} of {total} taken",
  "Je m'en occupe": "I'll bring it",
  "Libérer": "Free up",
  "Supprimer « {text} »": "Delete “{text}”",
  "Supprimer « {text} » de la liste ?": "Delete “{text}” from the list?",
  "Listez ce qu'il faut apporter (chips, glaçons, dessert…) : chaque invité choisit ce dont il s'occupe.":
    "List what's needed (crisps, ice, dessert…): each guest picks what they'll bring.",
  "Rien dans la liste pour l'instant. Proposez quelque chose à apporter !": "Nothing on the list yet. Suggest something to bring!",
  "Chose à apporter": "Thing to bring",
  "Chips, glaçons, dessert…": "Crisps, ice, dessert…",

  // privacy note (/confidentialite): every entry is a factual claim, see renderPrivacy in app.js
  "Confidentialité":
    "Privacy",
  "Accueil":
    "Home",
  "Party Invite sert à organiser une soirée entre proches. Pas de compte, pas d'e-mail, pas de mot de passe, pas de publicité. Voici ce que le site garde, et pourquoi.":
    "Party Invite is for organising a party with people you know. No account, no email, no password, no ads. Here is what the site keeps, and why.",
  "Ce que le site enregistre":
    "What the site stores",
  "Le prénom que vous tapez, votre réponse (oui, peut-être, non) et, si vous l'indiquez, les personnes qui viennent avec vous.":
    "The first name you type, your answer (yes, maybe, no) and, if you say so, the people coming with you.",
  "Ce que vous publiez : commentaires, réactions, images et photos, ce que vous ajoutez à la liste « Qui apporte quoi ? » et les chansons que vous ajoutez à la playlist.":
    "What you post: comments, reactions, pictures and photos, what you add to the “Who's bringing what?” list and the songs you add to the playlist.",
  "Si vous organisez : les informations de l'événement (titre, date, heure, adresse, détails, thème, couleurs, image de fond, lien de playlist). Si vous connectez Spotify : le nom de votre compte et l'autorisation d'ajouter des chansons à votre playlist, gardée chiffrée.":
    "If you are the organiser: the event's details (title, date, time, address, details, theme, colours, background picture, playlist link). If you connect Spotify: the name of your account and the permission to add songs to your playlist, kept encrypted.",
  "Tout cela sert à afficher l'événement à ses invités. Le tableau de bord du responsable du site en tire un résumé : voir « Qui voit quoi ».":
    "All of this is used to show the event to its guests. The dashboard of the person who runs the site draws a summary from it: see “Who sees what”.",
  "Ce qui reste dans votre navigateur":
    "What stays in your browser",
  "Quand vous créez ou rejoignez un événement, le site tire une clé secrète au hasard et la range dans ce navigateur (stockage local), avec votre prénom, la liste de vos événements et la langue choisie. C'est cette clé qui vous reconnaît.":
    "When you create or join an event, the site draws a random secret key and keeps it in this browser (local storage), with your first name, the list of your events and the language you chose. That key is how the site recognises you.",
  "Si vous effacez les données du navigateur ou changez de téléphone, la clé est perdue. Seul votre lien personnel (« Mon lien personnel », en bas de l'événement) permet de retrouver votre place. Gardez-le pour vous : quiconque l'a peut agir à votre place.":
    "If you clear the browser's data or change phone, the key is lost. Only your personal link (“My personal link”, at the bottom of the event) gets you back in. Keep it to yourself: anyone who has it can act as you.",
  "Le site ne dépose qu'un seul cookie : il dure 15 minutes et ne concerne que l'organisateur, au moment où il connecte Spotify. Aucun cookie de suivi.":
    "The site sets a single cookie: it lasts 15 minutes and only concerns the organiser, at the moment they connect Spotify. No tracking cookies.",
  "Qui voit quoi":
    "Who sees what",
  "Toute personne qui a le lien de l'événement voit son titre, sa date et son heure, son thème, ses couleurs et son image de fond, le prénom de l'organisateur et le nombre de personnes qui viennent.":
    "Anyone who has the event's link sees its title, date and time, theme, colours and background picture, the organiser's first name and how many people are coming.",
  "Une fois entrés avec leur prénom, les invités voient le reste : adresse, détails, invités et réponses, commentaires, photos, listes et chansons.":
    "Once they are in with their first name, guests see the rest: address, details, guests and answers, comments, photos, lists and songs.",
  "Les organisateurs peuvent retirer un invité et supprimer un commentaire ou une photo.":
    "Organisers can remove a guest and delete a comment or a photo.",
  "Les images s'ouvrent par une adresse impossible à deviner, sans autre vérification : une personne à qui l'on transmet cette adresse peut voir l'image.":
    "Pictures open from an address that can't be guessed, with no other check: someone who is given that address can see the picture.",
  "Les autres services":
    "Other services",
  "Cloudflare héberge le site, sa base de données et ses fichiers. Comme tout hébergeur, il reçoit votre adresse IP pour vous répondre et tient des journaux techniques.":
    "Cloudflare hosts the site, its database and its files. Like any host, it receives your IP address in order to answer you, and keeps technical logs.",
  "La mesure d'audience de Cloudflare, quand elle est activée, compte les visites sans cookie.":
    "Cloudflare's audience measurement, when it is switched on, counts visits without cookies.",
  "Les polices d'écriture sont chargées depuis Google Fonts : Google reçoit donc votre adresse IP à l'ouverture du site.":
    "Fonts are loaded from Google Fonts, so Google receives your IP address when the site opens.",
  "Spotify, seulement si l'organisateur ajoute une playlist : le lecteur et les pochettes viennent de Spotify, qui peut déposer ses propres cookies dans son lecteur. Vos recherches de chansons passent par notre serveur : Spotify reçoit le texte cherché, pas votre nom.":
    "Spotify, only if the organiser adds a playlist: the player and the cover pictures come from Spotify, which may set its own cookies in its player. Your song searches go through our server: Spotify receives the text you searched for, not your name.",
  "GIPHY, pour les GIF : votre recherche passe par notre serveur, GIPHY reçoit le texte cherché, pas votre nom ni votre adresse IP. Les GIF affichés, eux, sont chargés directement depuis GIPHY, qui voit alors votre adresse IP.":
    "GIPHY, for GIFs: your search goes through our server, so GIPHY receives the text you searched for, not your name or your IP address. The GIFs on screen, however, are loaded straight from GIPHY, which then sees your IP address.",
  "Les boutons WhatsApp, Google Agenda et Itinéraire (Google Maps) n'ouvrent ces services que lorsque vous les touchez.":
    "The WhatsApp, Google Calendar and Directions (Google Maps) buttons only open those services when you tap them.",
  "Comment c'est protégé":
    "How it is protected",
  "Le serveur ne garde qu'une empreinte de votre clé (un hachage), pas la clé elle-même.":
    "The server only keeps a fingerprint of your key (a hash), not the key itself.",
  "Le site n'enregistre pas votre adresse IP. Pour freiner les abus, il compte les demandes trop rapprochées à partir d'une empreinte de cette adresse ; ces compteurs sont effacés au plus tard le lendemain.":
    "The site does not store your IP address. To slow down abuse, it counts requests that come too fast using a fingerprint of that address; these counters are erased the next day at the latest.",
  "Les photos sont réduites dans votre navigateur avant l'envoi, ce qui retire leurs informations cachées (lieu, appareil). Les GIF sont envoyés tels quels.":
    "Photos are shrunk in your browser before they are sent, which removes their hidden information (place, device). GIFs are sent as they are.",
  "Combien de temps":
    "How long",
  "Après une suppression, des sauvegardes techniques de la base chez Cloudflare peuvent encore contenir les données pendant 30 jours au plus.":
    "After a deletion, technical backups of the database at Cloudflare may still hold the data for 30 days at most.",
  "Faire supprimer vos données":
    "Getting your data removed",
  "Vous pouvez supprimer vous-même vos commentaires et vos photos.":
    "You can delete your own comments and photos yourself.",
  "L'organisateur peut vous retirer de l'événement : votre prénom, votre réponse, vos commentaires, réactions et photos sont effacés. Les chansons ajoutées restent dans sa playlist Spotify, et ce que vous aviez mis dans la liste « Qui apporte quoi ? » reste, sans votre prénom. L'empreinte de votre clé est gardée jusqu'à la suppression de l'événement, pour que ce navigateur ne puisse pas revenir.":
    "The organiser can remove you from the event: your first name, your answer, your comments, reactions and photos are erased. Songs you added stay in their Spotify playlist, and what you put on the “Who's bringing what?” list stays, without your name. The fingerprint of your key is kept until the event is deleted, so that this browser can't come back.",
  "Le créateur de l'événement peut le supprimer : tout est effacé, pour tout le monde. Seule la playlist reste sur Spotify.":
    "The event's creator can delete it: everything is erased, for everyone. Only the playlist stays on Spotify.",
  "Pour faire retirer vos données, demandez à l'organisateur de votre événement.":
    "To have your data removed, ask the organiser of your event.",
  "Vous pouvez aussi écrire au responsable du site : {email}":
    "You can also write to the person who runs the site: {email}",
  "La durée de conservation n'a pas pu être chargée. Réessayez plus tard.":
    "The retention period could not be loaded. Try again later.",
  "Un événement et tout son contenu sont supprimés automatiquement une fois passés {n} jours après sa date (mais jamais moins de {grace} jours après sa création ou sa dernière modification par un organisateur). Son créateur peut le supprimer avant.":
    "An event and everything in it are deleted automatically once {n} days have passed after its date (but never less than {grace} days after it was created or last edited by an organiser). Its creator can delete it sooner.",
  "Un événement et tout son contenu restent en ligne jusqu'à ce que son créateur le supprime : il n'y a pas de suppression automatique pour l'instant.":
    "An event and everything in it stay online until its creator deletes it: there is no automatic deletion for now.",

  // the site owner's dashboard (/admin) and its sentence on the privacy page
  "Tableau de bord":
    "Dashboard",
  "{n} o":
    "{n} B",
  "{n} Ko":
    "{n} KB",
  "{n} Mo":
    "{n} MB",
  "{n} Go":
    "{n} GB",
  "Cette page n'existe pas.":
    "This page doesn't exist.",
  "Réservé au responsable du site.":
    "For the person who runs the site only.",
  "Clé d'administration":
    "Admin key",
  "Ouvrir le tableau de bord":
    "Open the dashboard",
  "{n} oui":
    "{n} yes",
  "{n} peut-être":
    "{n} maybe",
  "{n} non":
    "{n} no",
  "{n} commentaire":
    "{n} comment",
  "{n} commentaires":
    "{n} comments",
  "{n} photo":
    "{n} photo",
  "{n} photos":
    "{n} photos",
  "{n} chanson":
    "{n} song",
  "{n} chansons":
    "{n} songs",
  "{n} chose à apporter":
    "{n} thing to bring",
  "{n} choses à apporter":
    "{n} things to bring",
  "Dernière activité : {when}":
    "Last activity: {when}",
  "… et {n} autre.":
    "… and {n} more.",
  "… et {n} autres.":
    "… and {n} more.",
  "Événements créés":
    "Events created",
  "Personnes inscrites":
    "People who joined",
  "Réactions":
    "Reactions",
  "Chansons ajoutées":
    "Songs added",
  "Choses à apporter":
    "Things to bring",
  "Les événements : titre, date, heure, adresse, détails, thème, couleurs, lien de playlist, réglages.":
    "Events: title, date, time, address, details, theme, colours, playlist link, settings.",
  "Les personnes de chaque événement : prénom, réponse, accompagnants, empreinte de leur clé.":
    "The people of each event: first name, answer, companions, fingerprint of their key.",
  "Les commentaires.":
    "Comments.",
  "Les réactions aux commentaires.":
    "Reactions to comments.",
  "La liste des photos de l'album : qui a publié quoi (les fichiers sont comptés plus bas).":
    "The list of album photos: who posted what (the files are counted below).",
  "Les chansons ajoutées à la playlist depuis le site.":
    "Songs added to the playlist from the site.",
  "La liste « Qui apporte quoi ? ».":
    "The “Who's bringing what?” list.",
  "Les images de fond des événements.":
    "The events' background pictures.",
  "Les connexions Spotify des organisateurs : nom du compte, autorisations chiffrées.":
    "Organisers' Spotify connections: account name, encrypted permissions.",
  "Les empreintes de clé des doublons fusionnés, pour qu'ils ouvrent la bonne personne.":
    "Key fingerprints of merged duplicates, so that they open the right person.",
  "Les empreintes de clé des personnes retirées, pour qu'elles ne reviennent pas.":
    "Key fingerprints of removed people, so that they can't come back.",
  "Le numéro de version de chaque événement, pour les mises à jour en direct.":
    "Each event's version number, for live updates.",
  "Les compteurs anti-abus et les tickets de calendrier, effacés au plus tard le lendemain.":
    "Anti-abuse counters and calendar tickets, erased the next day at the latest.",
  "Les connexions Spotify en cours, valables 15 minutes.":
    "Spotify connections in progress, valid for 15 minutes.",
  "Pas encore décrite ici.":
    "Not described here yet.",
  "Mis à jour à {time}":
    "Updated at {time}",
  "Actualiser":
    "Refresh",
  "Verrouiller":
    "Lock",
  "En chiffres":
    "In numbers",
  "Aujourd'hui":
    "Today",
  "À venir":
    "Upcoming",
  "Passés":
    "Past",
  "Personnes":
    "People",
  "Aujourd'hui et à venir":
    "Today and upcoming",
  "Aucun événement à venir.":
    "No upcoming event.",
  "Événements passés":
    "Past events",
  "Aucun événement passé.":
    "No past event.",
  "Activité récente":
    "Recent activity",
  "Ajouts":
    "Added",
  "24 h":
    "24 h",
  "7 jours":
    "7 days",
  "30 jours":
    "30 days",
  "Données enregistrées":
    "Stored data",
  "Table de la base":
    "Database table",
  "Lignes":
    "Rows",
  "Fichiers":
    "Files",
  "Nombre":
    "Count",
  "Photos de l'album":
    "Album photos",
  "Miniatures de l'album":
    "Album thumbnails",
  "Images des commentaires":
    "Pictures in comments",
  "Autres fichiers":
    "Other files",
  "Images de fond (dans la base)":
    "Background pictures (in the database)",
  "Le stockage des photos n'est pas activé sur ce site.":
    "Photo storage isn't enabled on this site.",
  "Il y a plus de fichiers : seuls les {n} premiers sont comptés.":
    "There are more files: only the first {n} are counted.",
  "Taille de la base de données : {size}":
    "Database size: {size}",
  "Réglages du site":
    "Site settings",
  "Suppression automatique des anciens événements":
    "Automatic deletion of old events",
  "{n} jour après leur date":
    "{n} day after their date",
  "{n} jours après leur date":
    "{n} days after their date",
  "Chansons ajoutées depuis le site (Spotify)":
    "Songs added from the site (Spotify)",
  "GIF dans les commentaires":
    "GIFs in comments",
  "Photos (album et commentaires)":
    "Photos (album and comments)",
  "Adresse de contact sur la page Confidentialité":
    "Contact address on the Privacy page",
  "Ce tableau de bord ne montre ni prénoms, ni adresses, ni commentaires, ni photos. Voir <a href=\"/confidentialite\">Confidentialité</a>.":
    "This dashboard shows no first names, no addresses, no comments and no photos. See <a href=\"/confidentialite\">Privacy</a>.",
  "Le responsable du site peut activer un tableau de bord. Il y voit, pour chaque événement, son titre, sa date, son heure, quand il a été créé et quand il a servi pour la dernière fois, et des nombres : personnes inscrites, réponses, commentaires, photos, chansons, choses à apporter. Ce tableau de bord ne montre ni les prénoms, ni l'adresse, ni les détails, ni les commentaires, ni les photos.":
    "The person who runs the site can turn on a dashboard. It shows them, for each event, its title, date and time, when it was created and when it was last used, and counts: people who joined, answers, comments, photos, songs, things to bring. This dashboard shows no first names, no address, no details, no comments and no photos.",
};

// Turkish. Names are kept out of case endings ("{name} ile", "{name} adlı kişiyi") so that
// the text reads correctly whatever the name.
export const TR = {
  // language switch, errors, dates
  "Langue": "Dil",
  "Impossible de joindre le serveur. Vérifiez votre connexion, ou désactivez votre bloqueur de pubs pour ce site.":
    "Sunucuya ulaşılamıyor. Bağlantınızı kontrol edin veya bu site için reklam engelleyicinizi kapatın.",
  "Impossible de joindre le serveur. Vérifiez votre connexion.": "Sunucuya ulaşılamıyor. Bağlantınızı kontrol edin.",
  "Erreur ({status})": "Hata ({status})",
  "C'est aujourd'hui": "Bugün",
  "Demain !": "Yarın!",
  "J-{n}": "{n} gün kaldı",
  "C'était hier": "Dündü",
  "C'était il y a {n} jours": "{n} gün önceydi",
  "à l'instant": "az önce",
  "il y a {n} min": "{n} dk önce",

  // event form (create and edit)
  "Thème / dress code": "Tema / kıyafet kodu",
  "(facultatif)": "(isteğe bağlı)",
  "Années 80, tout en blanc…": "80'ler, baştan aşağı beyaz…",
  "Playlist": "Çalma listesi",
  "Lien de la playlist Spotify": "Spotify çalma listesi bağlantısı",
  "Astuce : dans Spotify, ouvrez la playlist → ⋯ → <em>Inviter des collaborateurs</em> et collez ce lien, pour que les invités puissent ajouter des chansons.":
    "İpucu: Spotify'da çalma listesini açın → ⋯ → <em>Ortak çalışanları davet et</em> ve o bağlantıyı buraya yapıştırın; böylece davetliler şarkı ekleyebilir.",
  "Message pour les invités": "Davetlilere mesaj",
  "Ajoutez vos chansons préférées": "En sevdiğiniz şarkıları ekleyin",
  "Date": "Tarih",
  "Heure": "Saat",
  "Adresse": "Adres",
  "Rue, ville": "Sokak, şehir",
  "Détails": "Ayrıntılar",
  "Apportez une bouteille, déguisements bienvenus…": "Bir şişe getirin, kostümle gelmek serbest…",
  "Votre prénom": "Adınız",
  "Pour que les invités sachent qui reçoit": "Davetliler kimin davet ettiğini bilsin",
  "Titre": "Başlık",

  // home
  "Mes événements": "Etkinliklerim",
  "Organisez une soirée": "Bir parti düzenleyin",
  "Créez un événement, partagez un lien. Les invités rejoignent avec leur prénom, sans appli ni compte.":
    "Bir etkinlik oluşturun, bağlantıyı paylaşın. Davetliler yalnızca adlarıyla katılır; uygulama da hesap da gerekmez.",
  "C'est quoi l'occasion ?": "Ne kutluyoruz?",
  "Soirée d'anniversaire": "Doğum günü partisi",
  "Créer l'événement et obtenir le lien": "Etkinliği oluştur ve bağlantıyı al",

  // my events
  "Événement sans titre": "Başlıksız etkinlik",
  "Créer un événement": "Etkinlik oluştur",
  "Les événements que vous avez ouverts dans ce navigateur.": "Bu tarayıcıda açtığınız etkinlikler.",
  "Hors ligne : liste enregistrée sur cet appareil.": "Çevrimdışı: bu cihazda kayıtlı liste.",
  "J'organise": "Düzenlediklerim",
  "Aucun pour l'instant. <a href=\"/\">Créez un événement</a> !": "Henüz yok. <a href=\"/\">Bir etkinlik oluşturun</a>!",
  "Je suis invité·e": "Davetli olduklarım",
  "Quand quelqu'un vous envoie un lien et que vous le rejoignez, il apparaîtra ici.":
    "Biri size bağlantı gönderdiğinde ve etkinliğe katıldığınızda burada görünür.",
  "{n} vient": "{n} kişi geliyor",
  "{n} viennent": "{n} kişi geliyor",

  // join
  "Cet événement n'existe pas (ou le lien est incomplet).": "Böyle bir etkinlik yok (ya da bağlantı eksik).",
  "{name} vous invitent à": "{name} sizi davet ediyor:",
  "{name} vous invite à": "{name} sizi davet ediyor:",
  "Vous êtes invité·e à": "Davetlisiniz:",
  "Cette soirée est passée.": "Bu parti sona erdi.",
  "Seuls les invités qui s'étaient inscrits peuvent encore ouvrir la page. Ouvrez votre lien personnel, ou le lien depuis le téléphone ou le navigateur que vous aviez utilisé. Sinon, demandez à l'organisateur.":
    "Sayfayı artık yalnızca daha önce katılmış davetliler açabilir. Kişisel bağlantınızı açın ya da bağlantıyı daha önce kullandığınız telefondan veya tarayıcıdan açın. Olmazsa organizatöre sorun.",
  "Les inscriptions sont fermées.": "Kayıtlar kapalı.",
  "L'organisateur a fermé l'événement aux nouveaux invités. Déjà inscrit·e ? Ouvrez votre lien personnel, ou le lien depuis le téléphone ou le navigateur que vous aviez utilisé.":
    "Organizatör etkinliği yeni davetlilere kapattı. Daha önce katıldınız mı? Kişisel bağlantınızı açın ya da bağlantıyı daha önce kullandığınız telefondan veya tarayıcıdan açın.",
  "{n} personne vient déjà": "Şimdiden {n} kişi geliyor",
  "{n} personnes viennent déjà": "Şimdiden {n} kişi geliyor",
  "Comment vous appelez-vous ?": "Adınız ne?",
  "Rejoindre la soirée": "Partiye katıl",
  "Pas besoin de compte. Ce navigateur se souviendra de vous.": "Hesap gerekmez. Bu tarayıcı sizi hatırlar.",

  // RSVP and plus-ones
  "Vous venez&nbsp;?": "Geliyor musunuz?",
  "Vous venez ?": "Geliyor musunuz?",
  "Je viens": "Geliyorum",
  "Peut-être": "Belki",
  "Je ne peux pas": "Gelemiyorum",
  "Oui": "Evet",
  "Non": "Hayır",
  "Votre réponse : <strong>{answer}</strong>": "Yanıtınız: <strong>{answer}</strong>",
  "Répondez en un geste, vous pourrez changer d'avis.": "Tek dokunuşla yanıtlayın, fikrinizi sonra değiştirebilirsiniz.",
  "Votre réponse": "Yanıtınız",
  " et ": " ve ",
  "{n} autre personne": "{n} kişi daha",
  "{n} autre personnes": "{n} kişi daha",
  "{n} personne": "{n} kişi",
  "{n} personnes": "{n} kişi",
  "Avec {n} personne": "{n} kişiyle birlikte",
  "Avec {n} personnes": "{n} kişiyle birlikte",
  "Avec quelqu'un&nbsp;?": "Biriyle mi geliyorsunuz?",
  "Nombre d'accompagnants": "Ek kişi sayısı",
  "Une personne de moins": "Bir kişi azalt",
  "Une personne de plus": "Bir kişi artır",
  "Modifier": "Düzenle",
  "Prénoms facultatifs": "Adlar isteğe bağlı",
  "Ajouter": "Ekle",
  "Jusqu'à {n} accompagnant par invité.": "Davetli başına en fazla {n} ek kişi.",
  "Jusqu'à {n} accompagnants par invité.": "Davetli başına en fazla {n} ek kişi.",
  "L'hôte limite maintenant à +{n} par invité.": "Ev sahibi artık davetli başına en fazla +{n} kişiye izin veriyor.",
  "L'hôte limite maintenant à aucun accompagnant par invité.": "Ev sahibi artık ek kişi getirilmesine izin vermiyor.",
  "Qui vient avec vous&nbsp;?": "Sizinle kim geliyor?",
  "Les prénoms sont facultatifs : ils apparaîtront dans la liste des invités.": "Adlar isteğe bağlı: yazarsanız davetli listesinde görünür.",
  "Prénom de la personne {n}": "{n}. kişinin adı",
  "Retirer la personne {n}": "{n}. kişiyi çıkar",
  "Ajouter une personne": "Kişi ekle",
  "Aucun": "Yok",
  "Sans limite": "Sınırsız",

  // common buttons
  "Enregistrer": "Kaydet",
  "Enregistré": "Kaydedildi",
  "Annuler": "İptal",
  "Fermer": "Kapat",
  "Supprimer": "Sil",
  "Retirer": "Çıkar",
  "Voir les commentaires plus anciens": "Daha eski yorumları gör",
  "Chargement…": "Yükleniyor…",
  "Retirer « {title} » de la playlist": "“{title}” şarkısını çalma listesinden kaldır",
  "Retirer « {title} » de la playlist ?": "“{title}” çalma listesinden kaldırılsın mı?",
  "Retirée de la playlist": "Çalma listesinden kaldırıldı",
  "Copier": "Kopyala",

  // event page
  "Salut {name}": "Merhaba {name}",
  "Notifications": "Bildirimler",
  "Votre événement est en ligne&nbsp;!": "Etkinliğiniz yayında!",
  "Invitez du monde": "İnsanları davet edin",
  "Toute personne ayant ce lien peut rejoindre.": "Bu bağlantıya sahip herkes katılabilir.",
  "Événement fermé aux nouveaux invités : ce lien n'ouvre plus la page qu'aux personnes déjà inscrites.":
    "Etkinlik yeni davetlilere kapalı: bu bağlantı sayfayı artık yalnızca daha önce katılmış kişilere açıyor.",
  "Fermer l'événement aux nouveaux invités": "Etkinliği yeni davetlilere kapat",
  "Les personnes déjà inscrites gardent l'accès. Le lien ne permet plus de rejoindre.": "Daha önce katılmış kişiler erişmeye devam eder. Bağlantıyla artık katılmak mümkün olmaz.",
  "L'événement est fermé aux nouveaux invités": "Etkinlik yeni davetlilere kapatıldı",
  "L'événement est rouvert aux nouveaux invités": "Etkinlik yeni davetlilere yeniden açıldı",
  "Partager…": "Paylaş…",
  "Lien copié": "Bağlantı kopyalandı",
  "Itinéraire": "Yol tarifi",
  "Modifier les détails": "Ayrıntıları düzenle",
  "Changer mon prénom": "Adımı değiştir",
  "Mon lien personnel": "Kişisel bağlantım",
  "Ce lien ouvre cet événement en tant que vous sur un autre téléphone ou navigateur.": "Bu bağlantı, etkinliği başka bir telefonda veya tarayıcıda sizin adınıza açar.",
  "Gardez-le pour vous : toute personne qui l'a peut agir à votre place.": "Kimseyle paylaşmayın: bu bağlantıya sahip olan herkes sizin adınıza işlem yapabilir.",
  "Lien personnel copié": "Kişisel bağlantı kopyalandı",
  "Vous êtes connecté·e en tant que {name}": "{name} olarak giriş yaptınız",
  "Ce lien personnel ne fonctionne plus.": "Bu kişisel bağlantı artık çalışmıyor.",
  "Ce navigateur est déjà dans cet événement en tant que {current}. Continuer en tant que {name} ?": "Bu tarayıcı etkinlikte zaten {current} olarak kayıtlı. {name} olarak devam edilsin mi?",
  "Vous êtes encore dans l'événement sur un autre téléphone ou navigateur ? Ouvrez ici votre lien personnel.": "Etkinliğe başka bir telefondan veya tarayıcıdan hâlâ girebiliyor musunuz? Kişisel bağlantınızı burada açın.",

  // guests
  "Invités": "Davetliler",
  "Viennent": "Gelenler",
  "Ne viennent pas": "Gelmeyenler",
  "Pas encore répondu": "Henüz yanıtlamayanlar",
  "vous": "siz",
  "hôte": "ev sahibi",
  " (hôte)": " (ev sahibi)",
  "Vient avec {name}": "{name} ile geliyor",
  "avec {name}": "{name} ile",
  "{n} personne avec {name}": "{name} ile {n} kişi",
  "{n} personnes avec {name}": "{name} ile {n} kişi",
  "Accompagnants par invité": "Davetli başına ek kişi",
  "Réglage enregistré": "Ayar kaydedildi",
  "Les invités viennent seuls": "Davetliler tek başına gelir",
  "Touchez un invité pour en faire un co-hôte, ou pour retirer un doublon.": "Bir davetliyi ortak ev sahibi yapmak ya da yinelenen bir kaydı çıkarmak için üzerine dokunun.",
  "Retirer des hôtes": "Ev sahipliğinden çıkar",
  "Faire co-hôte": "Ortak ev sahibi yap",
  "Doublon ?": "Yinelenen kayıt mı?",
  "Si {name} est la même personne qu'un autre invité, fusionnez : ses commentaires, réactions, chansons, photos et sa réponse passent sur l'autre, et son lien continue de marcher.":
    "{name} başka bir davetliyle aynı kişiyse ikisini birleştirin: yorumları, tepkileri, şarkıları, fotoğrafları ve yanıtı diğerine aktarılır, bağlantısı da çalışmaya devam eder.",
  "Fusionner avec": "Şununla birleştir",
  "Fusionner avec…": "Şununla birleştir…",
  "Fusionner": "Birleştir",
  "Retirer {name} de l'événement": "{name} adlı kişiyi etkinlikten çıkar",
  "Faire de {name} un co-hôte ? Il pourra modifier l'événement, les couleurs et la playlist.":
    "{name} ortak ev sahibi yapılsın mı? Etkinliği, renkleri ve çalma listesini düzenleyebilecek.",
  "Retirer {name} des hôtes ?": "{name} ev sahipliğinden çıkarılsın mı?",
  "{name} est co-hôte": "{name} artık ortak ev sahibi",
  "{name} n'est plus hôte": "{name} artık ev sahibi değil",
  "Choisissez avec qui fusionner": "Kiminle birleştirileceğini seçin",
  "Fusionner {name} dans {into} ? {name} disparaît de la liste.": "{name}, {into} ile birleştirilsin mi? {name} listeden kaldırılır.",
  "{name} fusionné avec {into}": "{name}, {into} ile birleştirildi",
  "Retirer {name} ? Ses commentaires, réactions, chansons et photos ajoutées seront supprimés. Il ne pourra plus rejoindre depuis le même navigateur.":
    "{name} çıkarılsın mı? Yorumları, tepkileri, şarkıları ve eklediği fotoğraflar silinir. Aynı tarayıcıdan bir daha katılamaz.",
  "{name} a créé l'événement : il reste hôte et ne peut pas être retiré.": "Etkinliği {name} oluşturdu: ev sahibi olarak kalır ve çıkarılamaz.",
  "Vous ne faites plus partie de cet événement.": "Artık bu etkinliğin davetlisi değilsiniz.",
  "L'organisateur vous a retiré de la liste des invités. Contactez-le si c'est une erreur.": "Organizatör sizi davetli listesinden çıkardı. Bir yanlışlık olduğunu düşünüyorsanız kendisiyle iletişime geçin.",
  "{name} a été retiré": "{name} çıkarıldı",

  // music
  "Ouvrir dans Spotify": "Spotify'da aç",
  "Ouvrir la playlist": "Çalma listesini aç",
  "Connecté à Spotify ({account})": "Spotify'a bağlı ({account})",
  "Déconnecter": "Bağlantıyı kes",
  "Connectez votre compte Spotify pour que les invités ajoutent des chansons directement ici, même sans Spotify.":
    "Spotify hesabınızı bağlayın; davetliler Spotify'ları olmasa bile şarkıları doğrudan buradan ekleyebilsin.",
  "Connecter Spotify": "Spotify'ı bağla",
  "Ajout de chansons depuis l'appli : les clés Spotify ne sont pas encore configurées sur le serveur (visible par l'hôte seulement).":
    "Uygulamadan şarkı ekleme: Spotify anahtarları sunucuda henüz ayarlanmadı (bunu yalnızca ev sahibi görür).",
  "ou": "veya",
  "collez le lien d'une playlist": "bir çalma listesi bağlantısı yapıştırın",
  "Ajoutez une playlist Spotify pour que les invités puissent l'écouter et y ajouter leurs chansons.":
    "Bir Spotify çalma listesi ekleyin; davetliler dinleyip kendi şarkılarını ekleyebilsin.",
  "Ajouter une playlist": "Çalma listesi ekle",
  "Ajouter une chanson : titre ou artiste": "Şarkı ekle: şarkı adı veya sanatçı",
  "Playlist Spotify": "Spotify çalma listesi",
  "Ajoutées par les invités": "Davetlilerin ekledikleri",
  "par {name}": "Ekleyen: {name}",
  "Déconnecter Spotify ? Les invités ne pourront plus ajouter de chansons depuis l'appli.":
    "Spotify bağlantısı kesilsin mi? Davetliler artık uygulamadan şarkı ekleyemez.",
  "Déjà ajoutée": "Zaten eklendi",
  "Aucun résultat": "Sonuç yok",
  "Ajoutée à la playlist": "Çalma listesine eklendi",
  "Spotify est connecté. Les invités peuvent ajouter des chansons.": "Spotify bağlandı. Davetliler şarkı ekleyebilir.",
  "Connexion Spotify annulée.": "Spotify bağlantısı iptal edildi.",
  "Ce compte Spotify ne peut pas modifier la playlist de l'événement. Connectez le compte propriétaire, ou retirez le lien pour en créer une nouvelle.":
    "Bu Spotify hesabı etkinliğin çalma listesini düzenleyemiyor. Listenin sahibi olan hesabı bağlayın ya da yeni bir liste oluşturmak için bağlantıyı kaldırın.",
  "Ce compte Spotify n'est pas autorisé par l'appli Spotify (User Management).":
    "Bu Spotify hesabına Spotify uygulamasında izin verilmemiş (User Management).",
  "La connexion à Spotify a échoué, réessayez.": "Spotify'a bağlanılamadı, tekrar deneyin.",
  "La connexion à Spotify a expiré, réessayez.": "Spotify bağlantısının süresi doldu, tekrar deneyin.",

  // photos
  "Photos": "Fotoğraflar",
  "Photo": "Fotoğraf",
  "L'album photo n'est pas encore activé sur le serveur (visible par l'hôte seulement).":
    "Fotoğraf albümü sunucuda henüz etkinleştirilmedi (bunu yalnızca ev sahibi görür).",
  "Ajouter des photos": "Fotoğraf ekle",
  "L'album ouvre le jour de la fête ({day}). Revenez avec vos plus belles photos !":
    "Albüm parti günü açılacak ({day}). En güzel fotoğraflarınızla geri gelin!",
  "Photo de {name}": "Fotoğraf: {name}",
  "Pas encore de photos. Soyez le premier ou la première ! Elles restent ici, à part des commentaires.":
    "Henüz fotoğraf yok. İlk ekleyen siz olun! Fotoğraflar yorumlardan ayrı olarak burada durur.",
  "Ouvrir l'album aux invités seulement le jour de la fête": "Albümü davetlilere yalnızca parti günü aç",
  "L'album ouvrira le jour de la fête": "Albüm parti günü açılacak",
  "L'album est ouvert à tous": "Albüm herkese açık",
  "Envoi…": "Yükleniyor…",
  "Envoi {i}/{total}…": "Yükleniyor {i}/{total}…",
  "{file} : format non pris en charge": "{file}: desteklenmeyen biçim",
  "{n} photo ajoutée": "{n} fotoğraf eklendi",
  "{n} photos ajoutées": "{n} fotoğraf eklendi",
  " (+{n} autre)": " (+{n} tane daha)",
  " (+{n} autres)": " (+{n} tane daha)",
  "Photo précédente": "Önceki fotoğraf",
  "Photo suivante": "Sonraki fotoğraf",
  "Supprimer votre photo ?": "Fotoğrafınız silinsin mi?",
  "Supprimer la photo de {name} ?": "{name} adlı kişinin fotoğrafı silinsin mi?",
  "Photo supprimée": "Fotoğraf silindi",
  "Impossible de lire cette image": "Bu görsel okunamıyor",

  // comments
  "Commentaires": "Yorumlar",
  "Appui long sur un message pour réagir · glissez-le vers la droite pour répondre": "Tepki vermek için mesaja basılı tutun · yanıtlamak için sağa kaydırın",
  "Survolez un message et cliquez sur ⋯ (ou clic droit) pour réagir ou répondre": "Tepki vermek veya yanıtlamak için mesajın üzerine gelip ⋯ simgesine tıklayın (ya da sağ tıklayın)",
  "Votre commentaire": "Yorumunuz",
  "Écrivez un mot… (@ pour taguer quelqu'un)": "Bir şeyler yazın… (birini etiketlemek için @)",
  "Ajouter un emoji": "Emoji ekle",
  "Emojis": "Emojiler",
  "Ajouter un GIF": "GIF ekle",
  "GIFs": "GIF'ler",
  "Taguer quelqu'un": "Birini etiketle",
  "Ajouter une photo ou un GIF": "Fotoğraf veya GIF ekle",
  "Photo ou GIF du téléphone": "Telefondan fotoğraf veya GIF",
  "Envoyer": "Gönder",
  "Chercher un GIF (danse, champagne, fête…)": "GIF ara (dans, şampanya, parti…)",
  "Touchez un GIF pour l'envoyer · Powered by GIPHY": "Göndermek için bir GIF'e dokunun · Powered by GIPHY",
  "a réagi {emoji} à votre commentaire": "yorumunuza {emoji} tepkisi verdi",
  "a répondu à votre commentaire": "yorumunuzu yanıtladı",
  "vous a tagué·e": "sizi etiketledi",
  " : « {text} »": ": “{text}”",
  "Rien pour l'instant. Quand quelqu'un aime votre commentaire ou vous tague avec @{name}, ça s'affichera ici.":
    "Henüz bir şey yok. Biri yorumunuzu beğendiğinde veya sizi @{name} ile etiketlediğinde burada görünür.",
  "Épinglé": "Sabitlendi",
  "Vous": "Siz",
  "Message supprimé": "Mesaj silindi",
  "modifié": "düzenlendi",
  "Options du message": "Mesaj seçenekleri",
  "Options": "Seçenekler",
  "Pas encore de commentaires. Lancez-vous !": "Henüz yorum yok. İlk yorumu siz yazın!",
  "Réponse à <strong>{name}</strong>": "Yanıtlanan: <strong>{name}</strong>",
  "Annuler la réponse": "Yanıtı iptal et",
  "Modification de votre commentaire": "Yorumunuzu düzenliyorsunuz",
  "Annuler la modification": "Düzenlemeyi iptal et",
  "Plus d'emojis": "Daha fazla emoji",
  "Répondre": "Yanıtla",
  "Désépingler": "Sabitlemeyi kaldır",
  "Épingler en haut": "En üste sabitle",
  "Copier le texte": "Metni kopyala",
  "Texte copié": "Metin kopyalandı",
  "Message épinglé en haut des commentaires": "Mesaj yorumların en üstüne sabitlendi",
  "Message désépinglé": "Mesajın sabitlemesi kaldırıldı",
  "Supprimer ce message ?": "Bu mesaj silinsin mi?",
  "Recherche…": "Aranıyor…",
  "Aucun GIF trouvé.": "GIF bulunamadı.",
  "Les photos ne sont pas encore activées sur ce site": "Fotoğraflar bu sitede henüz etkin değil",
  "Ce fichier n'est pas une image": "Bu dosya bir görsel değil",
  "{n} images maximum par commentaire": "Yorum başına en fazla {n} görsel",
  "Ce clavier n'envoie pas encore d'images à ce site : utilisez le bouton photo":
    "Bu klavye bu siteye henüz görsel gönderemiyor: fotoğraf düğmesini kullanın",

  // host: colors, background, card styles
  "Couleurs": "Renkler",
  "Thèmes": "Temalar",
  "Personnaliser": "Özelleştir",
  "Boutons et liens": "Düğmeler ve bağlantılar",
  "Fond de la page": "Sayfa arka planı",
  "Cartes": "Kartlar",
  "Assortir": "Eşleştir",
  "Fond de la page assorti à la photo": "Sayfa arka planı fotoğrafla eşleştirildi",
  "Couleurs mises à jour": "Renkler güncellendi",
  "Changer le fond": "Arka planı değiştir",
  "Ajouter un fond": "Arka plan ekle",
  "Retirer l'image de fond": "Arka plan görselini kaldır",
  "Retirer l'image de fond ?": "Arka plan görseli kaldırılsın mı?",
  "Image de fond mise à jour": "Arka plan görseli güncellendi",
  "Image de fond retirée": "Arka plan görseli kaldırıldı",
  "Cette image est trop lourde, essayez-en une autre.": "Bu görsel çok büyük, başka bir tane deneyin.",
  "Style et disposition : {name}": "Stil ve düzen: {name}",
  "Style et disposition": "Stil ve düzen",
  "Style enregistré": "Stil kaydedildi",
  "Texte": "Metin",
  "Police : {what}": "Yazı tipi: {what}",
  "Police par défaut": "Varsayılan yazı tipi",
  "Couleur : {what}": "Renk: {what}",
  "Couleur par défaut": "Varsayılan renk",
  "Auto": "Otomatik",
  "Taille": "Boyut",
  "Largeur de la carte": "Kart genişliği",
  "Pleine": "Tam",
  "Moitié": "Yarım",
  "Monter la carte": "Kartı yukarı taşı",
  "Monter": "Yukarı",
  "Descendre la carte": "Kartı aşağı taşı",
  "Descendre": "Aşağı",
  "Mettez aussi la carte juste au-dessus ou en dessous en « Moitié » pour les placer côte à côte. Seule, elle reprend toute la largeur pour les invités.":
    "Yan yana durmaları için hemen üstteki veya alttaki kartı da “Yarım” yapın. Kart tek başına kalırsa davetlilere tam genişlikte görünür.",
  "Réinitialiser cette carte": "Bu kartı sıfırla",

  // theme names (COLORS)
  "Nuit blanche": "Beyaz Gece",
  "Violet": "Mor",
  "Minuit": "Gece Yarısı",
  "Bleu vif": "Canlı mavi",
  "Vert": "Yeşil",
  "Rose": "Pembe",
  "Rouge": "Kırmızı",
  "Orange": "Turuncu",
  "Nuit": "Gece",
  "Disco": "Disko",
  "Forêt": "Orman",

  // fonts (FONTS): only the description changes
  "Bricolage (moderne)": "Bricolage (modern)",
  "Classique": "Klasik",
  "Playfair (élégant)": "Playfair (zarif)",
  "Abril (magazine)": "Abril (dergi)",
  "Limelight (art déco)": "Limelight (art deco)",
  "Bebas (affiche)": "Bebas (afiş)",
  "Poppins (rond)": "Poppins (yuvarlak)",
  "Space Mono (machine à écrire)": "Space Mono (daktilo)",
  "Pacifico (rétro)": "Pacifico (retro)",
  "Lobster (bistrot)": "Lobster (bistro)",
  "Dancing Script (manuscrit)": "Dancing Script (el yazısı)",
  "Caveat (feutre)": "Caveat (keçeli kalem)",

  // cards (CARDS)
  "En-tête (titre, date)": "Üst bölüm (başlık, tarih)",
  "Adresse et description": "Adres ve açıklama",

  // edit page
  "Retour": "Geri",
  "Modifier l'événement": "Etkinliği düzenle",
  "Supprimer l'événement": "Etkinliği sil",
  "L'événement disparaît pour tout le monde : invités, réponses, commentaires et fond. La playlist Spotify, elle, reste sur Spotify. C'est définitif.":
    "Etkinlik herkes için silinir: davetliler, yanıtlar, yorumlar ve arka plan da gider. Spotify çalma listesi ise Spotify'da kalır. Bu işlem geri alınamaz.",
  "Supprimer « {title} »": "“{title}” etkinliğini sil",
  "Supprimer « {title} » pour tout le monde ?": "“{title}” herkes için silinsin mi?",
  "{n} invité perdra l'accès.": "{n} davetli erişimini kaybedecek.",
  "{n} invités perdront l'accès.": "{n} davetli erişimini kaybedecek.",
  "Cette action est définitive.": "Bu işlem geri alınamaz.",
  "Événement supprimé": "Etkinlik silindi",

  // add to calendar
  "Ajouter au calendrier": "Takvime ekle",
  "Calendrier du téléphone": "Telefon takvimi",
  "Apple, Outlook, Samsung… : ouvre ou télécharge un fichier .ics.": "Apple, Outlook, Samsung…: bir .ics dosyası açar veya indirir.",
  "Google Agenda": "Google Takvim",
  "L'heure de fin n'est pas connue : {n} heures sont prévues, à ajuster dans votre calendrier.":
    "Bitiş saati bilinmiyor: {n} saat ayrıldı, takviminizde düzeltebilirsiniz.",
  // "who brings what" list
  "Qui apporte quoi ?": "Kim ne getiriyor?",
  "{taken} sur {total} pris": "{taken} / {total} alındı",
  "Je m'en occupe": "Ben getiririm",
  "Libérer": "Serbest bırak",
  "Supprimer « {text} »": "“{text}” maddesini sil",
  "Supprimer « {text} » de la liste ?": "“{text}” listeden silinsin mi?",
  "Listez ce qu'il faut apporter (chips, glaçons, dessert…) : chaque invité choisit ce dont il s'occupe.":
    "Getirilmesi gerekenleri yazın (cips, buz, tatlı…): her davetli neyi getireceğini seçer.",
  "Rien dans la liste pour l'instant. Proposez quelque chose à apporter !": "Listede henüz bir şey yok. Getirilecek bir şey önerin!",
  "Chose à apporter": "Getirilecek şey",
  "Chips, glaçons, dessert…": "Cips, buz, tatlı…",

  // privacy note (/confidentialite): every entry is a factual claim, see renderPrivacy in app.js
  "Confidentialité":
    "Gizlilik",
  "Accueil":
    "Ana sayfa",
  "Party Invite sert à organiser une soirée entre proches. Pas de compte, pas d'e-mail, pas de mot de passe, pas de publicité. Voici ce que le site garde, et pourquoi.":
    "Party Invite, yakınlarınızla bir parti düzenlemek içindir. Hesap yok, e-posta yok, şifre yok, reklam yok. Sitenin neleri sakladığını ve nedenini aşağıda bulabilirsiniz.",
  "Ce que le site enregistre":
    "Sitenin kaydettikleri",
  "Le prénom que vous tapez, votre réponse (oui, peut-être, non) et, si vous l'indiquez, les personnes qui viennent avec vous.":
    "Yazdığınız ad, yanıtınız (evet, belki, hayır) ve belirtirseniz sizinle gelecek kişiler.",
  "Ce que vous publiez : commentaires, réactions, images et photos, ce que vous ajoutez à la liste « Qui apporte quoi ? » et les chansons que vous ajoutez à la playlist.":
    "Paylaştıklarınız: yorumlar, tepkiler, görseller ve fotoğraflar, “Kim ne getiriyor?” listesine ekledikleriniz ve çalma listesine eklediğiniz şarkılar.",
  "Si vous organisez : les informations de l'événement (titre, date, heure, adresse, détails, thème, couleurs, image de fond, lien de playlist). Si vous connectez Spotify : le nom de votre compte et l'autorisation d'ajouter des chansons à votre playlist, gardée chiffrée.":
    "Organizatörseniz: etkinlik bilgileri (başlık, tarih, saat, adres, ayrıntılar, tema, renkler, arka plan görseli, çalma listesi bağlantısı). Spotify'ı bağlarsanız: hesabınızın adı ve çalma listenize şarkı ekleme izni; bu izin şifrelenmiş olarak saklanır.",
  "Tout cela sert à afficher l'événement à ses invités. Le tableau de bord du responsable du site en tire un résumé : voir « Qui voit quoi ».":
    "Bunların hepsi etkinliği davetlilerine göstermek için kullanılır. Sitenin sorumlusunun kontrol paneli bunlardan bir özet çıkarır: “Kim neyi görür” bölümüne bakın.",
  "Ce qui reste dans votre navigateur":
    "Tarayıcınızda kalanlar",
  "Quand vous créez ou rejoignez un événement, le site tire une clé secrète au hasard et la range dans ce navigateur (stockage local), avec votre prénom, la liste de vos événements et la langue choisie. C'est cette clé qui vous reconnaît.":
    "Bir etkinlik oluşturduğunuzda veya bir etkinliğe katıldığınızda site rastgele bir gizli anahtar üretir ve bunu adınız, etkinlik listeniz ve seçtiğiniz dille birlikte bu tarayıcıda (yerel depolama) saklar. Site sizi bu anahtarla tanır.",
  "Si vous effacez les données du navigateur ou changez de téléphone, la clé est perdue. Seul votre lien personnel (« Mon lien personnel », en bas de l'événement) permet de retrouver votre place. Gardez-le pour vous : quiconque l'a peut agir à votre place.":
    "Tarayıcı verilerini silerseniz veya telefon değiştirirseniz anahtar kaybolur. Yerinizi yalnızca kişisel bağlantınızla (etkinliğin altındaki “Kişisel bağlantım”) geri alabilirsiniz. Onu kimseyle paylaşmayın: bağlantıya sahip olan herkes sizin adınıza işlem yapabilir.",
  "Le site ne dépose qu'un seul cookie : il dure 15 minutes et ne concerne que l'organisateur, au moment où il connecte Spotify. Aucun cookie de suivi.":
    "Site yalnızca tek bir çerez bırakır: 15 dakika sürer ve yalnızca Spotify'ı bağladığı anda organizatörü ilgilendirir. İzleme çerezi yoktur.",
  "Qui voit quoi":
    "Kim neyi görür",
  "Toute personne qui a le lien de l'événement voit son titre, sa date et son heure, son thème, ses couleurs et son image de fond, le prénom de l'organisateur et le nombre de personnes qui viennent.":
    "Etkinlik bağlantısına sahip olan herkes etkinliğin başlığını, tarihini ve saatini, temasını, renklerini ve arka plan görselini, organizatörün adını ve kaç kişinin geleceğini görür.",
  "Une fois entrés avec leur prénom, les invités voient le reste : adresse, détails, invités et réponses, commentaires, photos, listes et chansons.":
    "Adlarıyla içeri girdikten sonra davetliler gerisini de görür: adres, ayrıntılar, davetliler ve yanıtları, yorumlar, fotoğraflar, listeler ve şarkılar.",
  "Les organisateurs peuvent retirer un invité et supprimer un commentaire ou une photo.":
    "Organizatörler bir davetliyi çıkarabilir, bir yorumu veya fotoğrafı silebilir.",
  "Les images s'ouvrent par une adresse impossible à deviner, sans autre vérification : une personne à qui l'on transmet cette adresse peut voir l'image.":
    "Görseller, tahmin edilemeyen bir adresten, başka bir denetim olmadan açılır: bu adres kendisine iletilen bir kişi görseli görebilir.",
  "Les autres services":
    "Diğer hizmetler",
  "Cloudflare héberge le site, sa base de données et ses fichiers. Comme tout hébergeur, il reçoit votre adresse IP pour vous répondre et tient des journaux techniques.":
    "Siteyi, veritabanını ve dosyalarını Cloudflare barındırır. Her barındırma hizmeti gibi, size yanıt verebilmek için IP adresinizi alır ve teknik günlükler tutar.",
  "La mesure d'audience de Cloudflare, quand elle est activée, compte les visites sans cookie.":
    "Cloudflare'in ziyaret ölçümü, etkinleştirildiğinde ziyaretleri çerez kullanmadan sayar.",
  "Les polices d'écriture sont chargées depuis Google Fonts : Google reçoit donc votre adresse IP à l'ouverture du site.":
    "Yazı tipleri Google Fonts'tan yüklenir; bu nedenle site açıldığında Google IP adresinizi alır.",
  "Spotify, seulement si l'organisateur ajoute une playlist : le lecteur et les pochettes viennent de Spotify, qui peut déposer ses propres cookies dans son lecteur. Vos recherches de chansons passent par notre serveur : Spotify reçoit le texte cherché, pas votre nom.":
    "Spotify, yalnızca organizatör bir çalma listesi eklerse: oynatıcı ve kapak görselleri Spotify'dan gelir ve Spotify oynatıcısına kendi çerezlerini bırakabilir. Şarkı aramalarınız sunucumuz üzerinden geçer: Spotify aradığınız metni alır, adınızı almaz.",
  "GIPHY, pour les GIF : votre recherche passe par notre serveur, GIPHY reçoit le texte cherché, pas votre nom ni votre adresse IP. Les GIF affichés, eux, sont chargés directement depuis GIPHY, qui voit alors votre adresse IP.":
    "GIPHY, GIF'ler için: aramanız sunucumuz üzerinden geçer, GIPHY aradığınız metni alır; adınızı ve IP adresinizi almaz. Ekranda gösterilen GIF'ler ise doğrudan GIPHY'den yüklenir ve GIPHY o zaman IP adresinizi görür.",
  "Les boutons WhatsApp, Google Agenda et Itinéraire (Google Maps) n'ouvrent ces services que lorsque vous les touchez.":
    "WhatsApp, Google Takvim ve Yol tarifi (Google Haritalar) düğmeleri bu hizmetleri yalnızca dokunduğunuzda açar.",
  "Comment c'est protégé":
    "Nasıl korunuyor",
  "Le serveur ne garde qu'une empreinte de votre clé (un hachage), pas la clé elle-même.":
    "Sunucu anahtarınızın kendisini değil, yalnızca bir parmak izini (özet değerini) saklar.",
  "Le site n'enregistre pas votre adresse IP. Pour freiner les abus, il compte les demandes trop rapprochées à partir d'une empreinte de cette adresse ; ces compteurs sont effacés au plus tard le lendemain.":
    "Site IP adresinizi kaydetmez. Kötüye kullanımı yavaşlatmak için, çok sık gelen istekleri bu adresin bir parmak izi üzerinden sayar; bu sayaçlar en geç ertesi gün silinir.",
  "Les photos sont réduites dans votre navigateur avant l'envoi, ce qui retire leurs informations cachées (lieu, appareil). Les GIF sont envoyés tels quels.":
    "Fotoğraflar gönderilmeden önce tarayıcınızda küçültülür; bu da gizli bilgilerini (konum, cihaz) siler. GIF'ler olduğu gibi gönderilir.",
  "Combien de temps":
    "Ne kadar süre",
  "Après une suppression, des sauvegardes techniques de la base chez Cloudflare peuvent encore contenir les données pendant 30 jours au plus.":
    "Bir silme işleminden sonra, veritabanının Cloudflare'deki teknik yedekleri verileri en fazla 30 gün daha içerebilir.",
  "Faire supprimer vos données":
    "Verilerinizi sildirmek",
  "Vous pouvez supprimer vous-même vos commentaires et vos photos.":
    "Yorumlarınızı ve fotoğraflarınızı kendiniz silebilirsiniz.",
  "L'organisateur peut vous retirer de l'événement : votre prénom, votre réponse, vos commentaires, réactions et photos sont effacés. Les chansons ajoutées restent dans sa playlist Spotify, et ce que vous aviez mis dans la liste « Qui apporte quoi ? » reste, sans votre prénom. L'empreinte de votre clé est gardée jusqu'à la suppression de l'événement, pour que ce navigateur ne puisse pas revenir.":
    "Organizatör sizi etkinlikten çıkarabilir: adınız, yanıtınız, yorumlarınız, tepkileriniz ve fotoğraflarınız silinir. Eklediğiniz şarkılar organizatörün Spotify çalma listesinde kalır; “Kim ne getiriyor?” listesine yazdıklarınız da adınız olmadan kalır. Bu tarayıcının geri dönememesi için anahtarınızın parmak izi etkinlik silinene kadar saklanır.",
  "Le créateur de l'événement peut le supprimer : tout est effacé, pour tout le monde. Seule la playlist reste sur Spotify.":
    "Etkinliği oluşturan kişi onu silebilir: her şey herkes için silinir. Yalnızca çalma listesi Spotify'da kalır.",
  "Pour faire retirer vos données, demandez à l'organisateur de votre événement.":
    "Verilerinizin silinmesi için etkinliğinizin organizatörüne başvurun.",
  "Vous pouvez aussi écrire au responsable du site : {email}":
    "Sitenin sorumlusuna da yazabilirsiniz: {email}",
  "La durée de conservation n'a pas pu être chargée. Réessayez plus tard.":
    "Saklama süresi yüklenemedi. Daha sonra tekrar deneyin.",
  "Un événement et tout son contenu sont supprimés automatiquement une fois passés {n} jours après sa date (mais jamais moins de {grace} jours après sa création ou sa dernière modification par un organisateur). Son créateur peut le supprimer avant.":
    "Bir etkinlik ve tüm içeriği, tarihinin üzerinden {n} gün geçtikten sonra otomatik olarak silinir (ancak oluşturulmasından veya bir organizatörün son değişikliğinden sonra {grace} günden önce asla silinmez). Etkinliği oluşturan kişi onu daha önce silebilir.",
  "Un événement et tout son contenu restent en ligne jusqu'à ce que son créateur le supprime : il n'y a pas de suppression automatique pour l'instant.":
    "Bir etkinlik ve tüm içeriği, onu oluşturan kişi silene kadar çevrimiçi kalır: şimdilik otomatik silme yoktur.",

  // the site owner's dashboard (/admin) and its sentence on the privacy page
  "Tableau de bord":
    "Kontrol paneli",
  "{n} o":
    "{n} B",
  "{n} Ko":
    "{n} KB",
  "{n} Mo":
    "{n} MB",
  "{n} Go":
    "{n} GB",
  "Cette page n'existe pas.":
    "Bu sayfa mevcut değil.",
  "Réservé au responsable du site.":
    "Yalnızca sitenin sorumlusu içindir.",
  "Clé d'administration":
    "Yönetici anahtarı",
  "Ouvrir le tableau de bord":
    "Kontrol panelini aç",
  "{n} oui":
    "{n} evet",
  "{n} peut-être":
    "{n} belki",
  "{n} non":
    "{n} hayır",
  "{n} commentaire":
    "{n} yorum",
  "{n} commentaires":
    "{n} yorum",
  "{n} photo":
    "{n} fotoğraf",
  "{n} photos":
    "{n} fotoğraf",
  "{n} chanson":
    "{n} şarkı",
  "{n} chansons":
    "{n} şarkı",
  "{n} chose à apporter":
    "getirilecek {n} şey",
  "{n} choses à apporter":
    "getirilecek {n} şey",
  "Dernière activité : {when}":
    "Son hareket: {when}",
  "… et {n} autre.":
    "… ve {n} tane daha.",
  "… et {n} autres.":
    "… ve {n} tane daha.",
  "Événements créés":
    "Oluşturulan etkinlikler",
  "Personnes inscrites":
    "Katılan kişiler",
  "Réactions":
    "Tepkiler",
  "Chansons ajoutées":
    "Eklenen şarkılar",
  "Choses à apporter":
    "Getirilecek şeyler",
  "Les événements : titre, date, heure, adresse, détails, thème, couleurs, lien de playlist, réglages.":
    "Etkinlikler: başlık, tarih, saat, adres, ayrıntılar, tema, renkler, çalma listesi bağlantısı, ayarlar.",
  "Les personnes de chaque événement : prénom, réponse, accompagnants, empreinte de leur clé.":
    "Her etkinlikteki kişiler: ad, yanıt, beraberindekiler, anahtarlarının parmak izi.",
  "Les commentaires.":
    "Yorumlar.",
  "Les réactions aux commentaires.":
    "Yorumlara verilen tepkiler.",
  "La liste des photos de l'album : qui a publié quoi (les fichiers sont comptés plus bas).":
    "Albümdeki fotoğrafların listesi: kim ne paylaştı (dosyalar aşağıda sayılır).",
  "Les chansons ajoutées à la playlist depuis le site.":
    "Siteden çalma listesine eklenen şarkılar.",
  "La liste « Qui apporte quoi ? ».":
    "“Kim ne getiriyor?” listesi.",
  "Les images de fond des événements.":
    "Etkinliklerin arka plan görselleri.",
  "Les connexions Spotify des organisateurs : nom du compte, autorisations chiffrées.":
    "Organizatörlerin Spotify bağlantıları: hesap adı, şifrelenmiş izinler.",
  "Les empreintes de clé des doublons fusionnés, pour qu'ils ouvrent la bonne personne.":
    "Birleştirilen kopyaların anahtar parmak izleri; doğru kişiyi açmaları için.",
  "Les empreintes de clé des personnes retirées, pour qu'elles ne reviennent pas.":
    "Çıkarılan kişilerin anahtar parmak izleri; geri dönememeleri için.",
  "Le numéro de version de chaque événement, pour les mises à jour en direct.":
    "Her etkinliğin sürüm numarası; canlı güncellemeler için.",
  "Les compteurs anti-abus et les tickets de calendrier, effacés au plus tard le lendemain.":
    "Kötüye kullanımı önleme sayaçları ve takvim biletleri; en geç ertesi gün silinir.",
  "Les connexions Spotify en cours, valables 15 minutes.":
    "Devam eden Spotify bağlantıları; 15 dakika geçerlidir.",
  "Pas encore décrite ici.":
    "Burada henüz açıklanmadı.",
  "Mis à jour à {time}":
    "Güncellendi: {time}",
  "Actualiser":
    "Yenile",
  "Verrouiller":
    "Kilitle",
  "En chiffres":
    "Sayılarla",
  "Aujourd'hui":
    "Bugün",
  "À venir":
    "Yaklaşan",
  "Passés":
    "Geçmiş",
  "Personnes":
    "Kişiler",
  "Aujourd'hui et à venir":
    "Bugün ve yaklaşanlar",
  "Aucun événement à venir.":
    "Yaklaşan etkinlik yok.",
  "Événements passés":
    "Geçmiş etkinlikler",
  "Aucun événement passé.":
    "Geçmiş etkinlik yok.",
  "Activité récente":
    "Son hareketler",
  "Ajouts":
    "Eklenenler",
  "24 h":
    "24 sa",
  "7 jours":
    "7 gün",
  "30 jours":
    "30 gün",
  "Données enregistrées":
    "Saklanan veriler",
  "Table de la base":
    "Veritabanı tablosu",
  "Lignes":
    "Satır",
  "Fichiers":
    "Dosyalar",
  "Nombre":
    "Adet",
  "Photos de l'album":
    "Albüm fotoğrafları",
  "Miniatures de l'album":
    "Albüm küçük resimleri",
  "Images des commentaires":
    "Yorumlardaki görseller",
  "Autres fichiers":
    "Diğer dosyalar",
  "Images de fond (dans la base)":
    "Arka plan görselleri (veritabanında)",
  "Le stockage des photos n'est pas activé sur ce site.":
    "Bu sitede fotoğraf depolama etkin değil.",
  "Il y a plus de fichiers : seuls les {n} premiers sont comptés.":
    "Daha fazla dosya var: yalnızca ilk {n} tanesi sayıldı.",
  "Taille de la base de données : {size}":
    "Veritabanı boyutu: {size}",
  "Réglages du site":
    "Site ayarları",
  "Suppression automatique des anciens événements":
    "Eski etkinliklerin otomatik silinmesi",
  "{n} jour après leur date":
    "tarihlerinden {n} gün sonra",
  "{n} jours après leur date":
    "tarihlerinden {n} gün sonra",
  "Chansons ajoutées depuis le site (Spotify)":
    "Siteden eklenen şarkılar (Spotify)",
  "GIF dans les commentaires":
    "Yorumlarda GIF",
  "Photos (album et commentaires)":
    "Fotoğraflar (albüm ve yorumlar)",
  "Adresse de contact sur la page Confidentialité":
    "Gizlilik sayfasında iletişim adresi",
  "Ce tableau de bord ne montre ni prénoms, ni adresses, ni commentaires, ni photos. Voir <a href=\"/confidentialite\">Confidentialité</a>.":
    "Bu panel adları, adresleri, yorumları ve fotoğrafları göstermez. Bkz. <a href=\"/confidentialite\">Gizlilik</a>.",
  "Le responsable du site peut activer un tableau de bord. Il y voit, pour chaque événement, son titre, sa date, son heure, quand il a été créé et quand il a servi pour la dernière fois, et des nombres : personnes inscrites, réponses, commentaires, photos, chansons, choses à apporter. Ce tableau de bord ne montre ni les prénoms, ni l'adresse, ni les détails, ni les commentaires, ni les photos.":
    "Sitenin sorumlusu bir kontrol paneli açabilir. Bu panelde her etkinlik için başlığı, tarihi, saati, ne zaman oluşturulduğunu ve en son ne zaman kullanıldığını, ayrıca sayıları görür: katılan kişiler, yanıtlar, yorumlar, fotoğraflar, şarkılar, getirilecek şeyler. Bu panel adları, adresi, ayrıntıları, yorumları ve fotoğrafları göstermez.",
};
