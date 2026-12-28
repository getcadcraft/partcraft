---
title: Sign and check files
summary: Sign a part file or an export with a key of your own, and check a signed file to see which key signed it and whether it has changed.
section: tasks
order: 128
keywords: sign, signature, verify signature, signed file, who signed, has the file changed, tamper, key, key print, signer card, sha-256, ecdsa, sig.json, approve, release a drawing, check a file
---

**Sign and check files**, in the lab build (0.16), lets you sign any file, such as a saved part or an STL, STEP or PDF export, and lets anyone with the file check it later. The signature is a small second file beside the first. The signed file is not changed.

## What a signature shows

- It shows **which key** signed the file, and that the file has not changed since: not by one byte.
- It does **not** show which person holds the key. Anyone can make a key and sign under any name. You learn whose key it is by comparing its **key print** with the signer: in person, or by a way you already trust.
- The time of signing is what the signer's computer clock said.

Nothing is sent anywhere: the key, the signature and the check are all worked out in your browser.

A signature is not the checksum line a saved part or assembly carries. The checksum only shows that a file is whole and unchanged by accident; anyone can write a new one. A signature says who signed it and cannot be made again without the key. See [the checksum in a saved file](topic:files#the-checksum-in-a-saved-file-lab-build).

## Open it

In the **View** group open {{ui:Views}} and choose {{ui:Sign and check files…}}. In the PRO-cad1 Ribbon layout it is on the **Evaluate** tab, next to **Compare with a file**.

## Sign a file

1. Choose {{ui:Sign a file…}} and pick the file.
2. The first time, type the name you sign under and choose {{ui:Make the key and sign}}.
3. PartCraft saves the signature as the file's name with `.sig.json` at the end, for example `Plate.stl.sig.json`.
4. Send both files together.

The card shows your name and key print. {{ui:Save my signer card}} saves a small `.signer.json` file with your name and public key, which others can add to their list. It holds no secret.

## Check a signature

1. Choose {{ui:Check a signature…}} and pick the file and its signature file, both at once or one after the other.
2. Read the answer:
   - **Signed by …, on your list.** The file is unchanged, and the key is one you added (your own key is always known).
   - **Signed as … by a key that is not on your list.** The file is unchanged, but you have not confirmed whose key it is.
   - **The file has changed since … signed it.** This is not the file that was signed.
   - **Not a valid signature.** The signature file was edited or is damaged.

If the file is one of the open part's own exports, the card says so too.

## Signers you know

Under {{ui:Signers I know}}, {{ui:Add a signer card…}} reads a `.signer.json` file; {{ui:Add this signer to my list}} does the same from a signature you have just checked. Compare the key print with the signer before you say yes. {{ui:Remove}} takes a signer off.

## Your key and this browser

Your private key is made in this browser and stays in it: it cannot be saved to a file or copied. Clearing the browser's data for this site, using another browser or computer, or using a private window gives you no key there; the next signature makes a new one with a new print. Signatures you made before still check, but you will need to give people your new signer card. The list of signers you know is kept the same way.

## Try it

1. Make any part, save it, and export it as STL.
2. Open **Sign and check files**, choose {{ui:Sign a file…}}, pick the STL and sign as "Ada". `Plate.stl.sig.json` is saved; opened in a text editor it shows the file's name, length and fingerprint, Ada, a time and a signature.
3. Choose {{ui:Check a signature…}} with the STL and the signature file: **Signed by Ada, on your list**, unchanged.
4. Change the model, export again and check the new STL with the old signature: **The file has changed since Ada signed it.**
5. Change the name inside the signature file with a text editor and check it: **Not a valid signature.**

## Limits

- A file over 500 MB cannot be signed or checked.
- The list of signers you know holds up to 200 cards.
- There are no settings to change.
