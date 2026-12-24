"""Answers for the word of the day: 256 five-letter words in each language.

Romanian words are spelled without diacritics in the dictionary too.
"""

ROMANIAN = """
acces acest acolo acord actor adaos adept adult agent album alibi alint altar amplu
amurg antic anume aport aprig arest arici aspru astru atent atlas atlet audio autor
avans avere avion bagaj balet balon balot banal baron bazar bazin beton bilet binar
birou bivol bizon blond bogat bonus botez bravo brici bronz brusc bufet buget bujor
butoi buton butuc cablu cadou cadru cafea caiet canal capac carne carte cazan cedru
cheie chiar cifru cinci citat clovn cobai cocor codru cojoc colac coleg colet comic
comod comun conac conte copac copie copil coral covor cuget cuplu curaj curat cutie
dafin debit decor deget demon depou desen dinte divan dolar domol dosar drept dublu
duios dulap dulce ecler ecran efect efort elice email etern exact extaz facil fagot
fagur felie ficat fidel fiert final fiord firav fizic flaut fluid foaie foame focar
forum frate front fruct fular furie galop garaj gazon gorun guler gutui hamac hotar
hotel ideal imens index intim izvor jeton juriu koala lacom lalea lapte laser latin
liber lider linie litru local logic lotus lucid lucru lunar magic maiou mamut marin
masiv matur medic mediu melon meniu merit metal metru miere minge minte minut miros
mixer moale mobil model molid motan motiv motor mugur munte mural muzeu naval negru
nisip nobil nomad noroc noros notar numai obraz ocean onest optic optim ordin orice
pahar palat palid panda panou papuc parte patru pavaj penar perie piept pilot pirat
pitic polar polen popas popor punct punte radar radio rapid rebus regat rigid rival
robot rubin sabie zefir
"""

ENGLISH = """
about above actor acute admit adult after again agree ahead alarm album alert alive
allow alone along amber angel angle ankle apple april apron arena argue arrow aside
audio award bacon badge baker basic beach beard begin bench berry birth black blade
blank blaze blend block bloom board bonus brain brave bread break brick bride brief
bring broad brook broom brown brush build cabin cable camel candy cargo carry catch
cause chain chair chalk charm chart chase cheap check cheek cheer chess chest chief
child choir cider civic claim class clean clear clerk click cliff climb clock cloth
cloud coach coast cocoa comet coral couch count court cover craft crane cream crest
crisp crowd crown curve cycle daily dairy dance delta depth diary diner dozen draft
drama dream dress drift drink drive eagle early earth easel elbow empty enjoy entry
equal event every extra fable faith false fancy feast fence ferry field final flame
flash fleet float flood floor flour fluid flute focus force forge frame fresh front
frost fruit giant glass globe glove grace grain grand grape graph grass great green
group guard guess guide habit happy heart heavy hobby honey horse hotel house human
humor index ivory jelly jewel judge juice kayak knife label large laser laugh layer
lemon level light limit linen local lucky lunar magic major maple march
medal melon mercy metal model money month motor mouse mouth movie music noble north
novel nurse ocean olive onion opera orbit organ other paint panel paper party
peace pearl piano pilot plant radio river
"""


def words(text):
    chosen = text.split()
    if len(set(chosen)) != len(chosen) or any(
        len(word) != 5 or not word.isascii() or not word.isalpha() for word in chosen
    ):
        raise ValueError("words must be unique and have five plain letters")
    return chosen
