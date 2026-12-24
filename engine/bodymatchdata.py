# Extras layer of this unofficial version (not in official Save Garage). GNU GPL v3, as the rest of Save Garage.
"""Which skin of the body goes with which face, for bodymatch.py. Made by extras-tools/gen_bodymatch.py from public tables of the
game's data (it says which, and how). Don't edit it by hand."""
# fairest first
TONES = ('porcelain', 'rose', 'sand', 'olive', 'brown', 'deep')
# who -> ((tone, for older people, build, upper body, lower body), ...): the first of a tone is the build nearest to the player's own
BODIES = {
    'lucia': (
        ('porcelain', 0, 0, '0e906361', '322b75c7'),
        ('porcelain', 0, 1, 'd74a821c', '117e020c'),
        ('porcelain', 0, 2, '6408bc24', '4b891809'),
        ('porcelain', 0, 3, 'dee9f8e6', '91733798'),
        ('rose', 0, 0, '806b7d17', '2d338191'),
        ('rose', 0, 1, '098bb855', 'cd13a1a6'),
        ('rose', 0, 2, 'bc717a02', 'a1137023'),
        ('rose', 0, 3, 'a6577e3d', '085575a3'),
        ('rose', 0, 4, '6a54ab80', '6e4a125f'),
        ('rose', 0, 5, '58c1192a', '6c6b7602'),
        ('rose', 0, 6, '4a287ab6', 'e6cf1ba8'),
        ('rose', 0, 7, '6f03ebe5', '60170e12'),
        ('rose', 1, 1, 'dedbc979', 'ff8e3bfa'),
        ('rose', 1, 4, '2e983408', '26ed03a6'),
        ('rose', 1, 5, 'cb047daf', 'd8d24eca'),
        ('rose', 1, 6, 'c689737e', 'f31d3444'),
        ('sand', 0, 0, '4a597a36', 'ab917c53'),
        ('sand', 0, 1, '116a380f', 'abeaf1c0'),
        ('sand', 0, 2, '2ab6b041', '634a1faf'),
        ('sand', 0, 3, '0001dc74', 'd1f69b2d'),
        ('sand', 0, 4, '23fe51e5', '31ac978d'),
        ('sand', 0, 5, '06a2205d', '3f8850ed'),
        ('sand', 0, 6, '7cdde247', '72056928'),
        ('sand', 0, 7, 'd80b4e87', 'd1287440'),
        ('sand', 1, 1, '1d03c7d6', '3a8a6095'),
        ('sand', 1, 4, '79b6fd59', '5f6a7308'),
        ('sand', 1, 5, 'e4e0dcdb', '4b8b68f3'),
        ('sand', 1, 6, '4fbb8803', '60124542'),
        ('olive', 0, 0, '6675a3a8', '06bed6f8'),
        ('olive', 0, 1, 'd8b2c602', '9af18562'),
        ('olive', 0, 2, '499da9b2', '09a9d095'),
        ('olive', 0, 3, 'd1478b4f', '88eb74e6'),
        ('olive', 0, 4, '47756642', '31a2cfa7'),
        ('olive', 0, 5, '8e2911d8', '899ea17f'),
        ('olive', 0, 6, 'e4a47f31', '45d060fd'),
        ('olive', 0, 7, 'f177fc87', '0182b7aa'),
        ('olive', 1, 1, 'ef1ee0e9', '987ee551'),
        ('olive', 1, 4, 'cbf26f3a', '5b3822d1'),
        ('olive', 1, 5, '48f70771', 'e85b5efb'),
        ('olive', 1, 6, '6229fa4a', 'e1b598c9'),
        ('brown', 0, 0, 'd16402d4', '19c25032'),
        ('brown', 0, 1, '9bade3ef', '3634aca6'),
        ('brown', 0, 2, '5c9871da', '19cc4248'),
        ('brown', 0, 3, 'c842ddd5', 'b50cef8a'),
        ('brown', 0, 4, '9f67ff4d', 'b22555ba'),
        ('brown', 0, 5, 'ef539b45', 'c517bf66'),
        ('brown', 0, 6, '1e7f7f84', 'a62011e6'),
        ('brown', 0, 7, 'f552f633', '54b23226'),
        ('brown', 1, 1, '08ca27b9', '5ad90258'),
        ('brown', 1, 4, '2366074b', '6a1d45a7'),
        ('brown', 1, 5, '011d3ed8', '05f44112'),
        ('brown', 1, 6, '0c71db69', '0ee96377'),
        ('deep', 0, 0, '30a94419', '8fac31b1'),
        ('deep', 0, 1, 'ced9d89f', '073a8c85'),
        ('deep', 0, 2, '45270712', '02506232'),
        ('deep', 0, 3, '4d941afd', 'aa9b62e4'),
    ),
    'jason': (
        ('porcelain', 0, 0, 'd5d8e958', 'b95973cf'),
        ('porcelain', 0, 1, 'cb78f440', '56e7ff6f'),
        ('porcelain', 0, 3, 'e4bfafef', '7e445d8c'),
        ('porcelain', 0, 4, '5effb36c', '11b6b925'),
        ('porcelain', 0, 6, '86b5d970', 'b3f74cf7'),
        ('rose', 0, 0, '2bf65238', '2199dbd1'),
        ('rose', 0, 1, '7ffd5c92', '115c9349'),
        ('rose', 0, 2, '4aa86d70', '952f57c7'),
        ('rose', 0, 3, '733367a8', '53a75c53'),
        ('rose', 0, 4, '8c352341', '6326fdcb'),
        ('rose', 0, 5, 'c3a643c5', 'cad079d6'),
        ('rose', 0, 6, '50d6b36c', 'c9161533'),
        ('rose', 0, 7, 'ab5052f7', '4f23e598'),
        ('rose', 0, 8, 'a739def6', '115c9349'),
        ('rose', 1, 0, '3cc9d6e0', 'c1ad5152'),
        ('rose', 1, 1, '4dacb222', '152847e3'),
        ('rose', 1, 5, '11dbdfbf', 'b812545a'),
        ('rose', 1, 6, '77cb8151', 'b471ebf7'),
        ('rose', 1, 7, '57dfac1f', 'eba01e6e'),
        ('sand', 0, 0, '504d0d6a', '2c4eaa09'),
        ('sand', 0, 1, '3bf8665e', 'fcd435c5'),
        ('sand', 0, 2, 'aa4c0a3f', '983ef93c'),
        ('sand', 0, 3, 'f46061ae', '70145642'),
        ('sand', 0, 4, '460f9188', 'a0816e1c'),
        ('sand', 0, 6, 'd2163e88', '895e5845'),
        ('sand', 0, 7, '9290502f', '1e035c9a'),
        ('sand', 1, 1, 'a70f21ed', 'e92d39f4'),
        ('sand', 1, 5, '69131d39', '61705aa2'),
        ('sand', 1, 6, 'bfdc9a15', '200d85a5'),
        ('sand', 1, 7, 'cd5e45c6', '0bcdb82f'),
        ('olive', 0, 0, 'bd301170', '566682c8'),
        ('olive', 0, 1, '6219b6a2', 'd2d31d4a'),
        ('olive', 0, 2, '3cd54088', '0eafad52'),
        ('olive', 0, 3, '6bfccada', 'c148fef2'),
        ('olive', 0, 4, 'fd44db9a', '49bec1e7'),
        ('olive', 0, 5, '4845169d', '692aa56e'),
        ('olive', 0, 6, 'd908929b', '32b4fa79'),
        ('olive', 0, 7, '353f4e41', '844acb15'),
        ('olive', 0, 8, '4d485049', 'd2d31d4a'),
        ('olive', 1, 0, 'beed6fa9', '7d87d261'),
        ('olive', 1, 1, '021208c8', '74b2ebcc'),
        ('olive', 1, 5, 'ba0bfa29', '3737c189'),
        ('olive', 1, 6, 'cecb7e21', '05761ffc'),
        ('olive', 1, 7, '480e73df', '96956faa'),
        ('brown', 0, 0, '18cf22e3', '316cc30d'),
        ('brown', 0, 1, 'ec2efb45', '1b56a917'),
        ('brown', 0, 2, '8669b4b1', 'b54c5b99'),
        ('brown', 0, 3, 'cc6385ee', '8ab7c48b'),
        ('brown', 0, 4, '07f31306', '70117f90'),
        ('brown', 0, 5, '75555c96', '3ad598a9'),
        ('brown', 0, 6, 'cf1e9c66', 'e256a63c'),
        ('brown', 0, 7, '29ad4ce4', 'dfd9ce6f'),
        ('brown', 0, 8, 'a41f5ddc', '1b56a917'),
        ('brown', 1, 0, '83cc9a1f', '8bbc73e1'),
        ('brown', 1, 1, 'aba81af2', '48ef0dcd'),
        ('brown', 1, 5, '9d4b2c81', '6a18f72f'),
        ('brown', 1, 6, 'a4b8479a', '0d0ffbae'),
        ('brown', 1, 7, 'ed4bd41e', 'c9efa29b'),
        ('deep', 0, 0, '41d08dc6', '6834c5ba'),
        ('deep', 0, 1, '3c04a054', '2b6da9b3'),
        ('deep', 0, 2, 'e38c4ee7', 'd62ae4a6'),
        ('deep', 0, 3, '53590a90', 'cf7d5c3d'),
        ('deep', 0, 4, 'f402fbe2', '3289b83d'),
        ('deep', 0, 7, '23fb7350', '554797bd'),
        ('deep', 0, 8, '30cde5d7', '2b6da9b3'),
    ),
}
# who -> {(tone, for older people): the heads with that skin}
HEADS = {
    'lucia': {
        ('porcelain', 0): (
            '1993942f 45f0f303 469caf38 703d200f 8d594dee aaff1592 e76ee9cc'
        ),
        ('rose', 0): (
            '0014ef91 0040dc7e 02aa267f 02f36fea 03130b6d 058156f6 07458858 0cc2e4be 0cd814ef 0e1bbdcb 12040710 127318e3 '
            '131e5330 136d1a12 14bd36bb 16136c79 188790af 18a3bfce 18b56782 19baa750 1a90b060 1b75a40d 1dba9c43 1dda6967 '
            '1f06a786 1ffba2ff 20a7fe5f 21b64fa4 2245d5d5 2362733d 2638f118 2698b81f 28fe187b 2989e05f 2a7e5836 2b7c8fdd '
            '2c1038ee 2c5f6442 2c961c9b 2df1159d 322b1e38 331dafdc 336aa26b 3541efca 3548d0a0 360bdb7e 373b31e5 37643418 '
            '3806c28f 3a4f77d8 4277bc62 4437b02b 463fffb7 4645f51b 46f0c4f9 4809255d 490f31e7 4e7106aa 4e74b9e6 4ee96461 '
            '4fb95e61 4ff336e8 5047add3 522d69aa 54d65e8d 560179dc 56f39bd1 5721332d 5725767b 57cba898 5a3a689e 5ac3d550 '
            '5c00a81c 5cebd390 5df8eca0 5eb1fca7 61631635 66303289 687e5982 68bbda96 69621c19 6a37d124 6ab4c25a 70b88974 '
            '711ce662 73799fd6 743f802b 74e32a30 7591e5fa 7610ef46 763b0498 76c36d09 78d11a40 7993bb62 7a07e4d5 7aec391b '
            '7d1df33c 7dc58124 7e03e132 826b65ab 855814f8 85b3e49b 85d96321 871176a3 885b1364 88bafa22 891f2f51 89a1ba6c '
            '89b0ac16 8a01b7a0 8af697f2 8ce27a3f 8e037457 8f75a21e 8fa1dc19 93d84c9c 96028ba3 960fd348 96f59415 971fe43e '
            '98f91378 9a179cfa 9a7df1d8 9a89983f 9bd0715a 9c9c9103 9d3c4ec4 9e48ea4e 9fbaccfd 9fda3d75 a18e56dc a20d3396 '
            'a5da7aa5 a6e7f5d2 a8bab4a1 a935c79e aa062d4b ac828d90 ae7a0c1d aea218d4 aec9b72f af934126 aff1f3a3 b053692b '
            'b1a293e6 b2257dc7 b310e2d5 b3d2ec8f b3fe9858 b438e6a9 b5231bf7 b6767ed1 b91f23b0 bab7d64e bb79d304 bc37fa74 '
            'bcdba8e0 bcddda97 be62b43a bf800b35 c2bceba3 c3917a7f c665c938 c776328b c7e2885b c89d73a8 c89f30c5 ca544199 '
            'cabbacc9 cb47d022 cc0ba891 cf3a9843 cf61ade5 d22330cf d2e94cf5 d32c7434 d432d32a d464b8b6 d4aac8c9 d62d6086 '
            'd722534d d945b6ec d9dfc3c9 da41b1ae da8c5efe dbc5cc83 dbe215df dc66a180 dd5cfe69 dfaab8bf e061fc53 e1a725e3 '
            'e1e5752d e2a1788f e2af2ea5 e4a7921e e4bd82d4 e5d0c50b e62a7719 e6616c36 e6e69dd5 e8f25495 e94af79e ea224457 '
            'ec088982 ec9f4959 ed9f6565 f12bcb9e f39c3003 f5a1bd79 f79dd95b f8668df9 fa6697a9 fc363f6b fd865e7b fe1f476b '
            'ff4e8b72 ffe14b5e'
        ),
        ('rose', 1): (
            '0af44f0d 0dec8bd4 0e223aee 0e3ce7d0 0f348d61 0fb5d21c 12dc12dd 1b4cf992 1c2a333b 20142892 23ef869f 2f647f66 '
            '3ddc201d 3fe9726c 4128174e 43392964 47de9ab2 4c742e90 50624111 59b07c7e 5b26bd41 5c8be7c3 5d190386 5e2c6b2e '
            '652f0c9b 6a7e83a8 71dd78b8 74d0a3b5 76a7ad2d 7947ae1c 7a0c12da 7cc7f8e8 81305fff 8467481c 8981f736 8ad32a86 '
            '8be1d1d7 8d5d9444 8e54237e 904d371b 92c016a7 9310635d 9628f5ad 9fe03a21 a40cfaee ae75d3a9 b0909e37 bbc81b07 '
            'c1bad1ba cb46ee43 ce11bf9a d200ba28 d33f74d7 d58ea2e7 d97c2226 e2313dea e23fcffc e3a00c82 e4c1414c e770edd3 '
            'ee6c5589 f18574e4 f1a983b1'
        ),
        ('sand', 0): (
            '00b2db16 10c7e834 27401b1c 29d1ef34 2c07da3b 2de8c8c5 347fd192 3b694bdd 41d7d86f 488f8515 4bb8a95d 4c3d1418 '
            '4c83a7c0 4ce31952 4daba401 5a82a8fb 5d92b73d 65aeb722 65d57302 66e4bb62 6825bad4 6b9d21ba 6e9f54e3 712ab19d '
            '7283cce7 7b643d92 8393b329 856ed55d 8754fe36 902d0a71 9069f45a 92048e95 9aa7fd17 a055c134 a4bf0a75 b6b98cd8 '
            'b780163a bf19db5d c236ee84 d5983c71 de78ce50 e143a799 e266a4a7 e7f624a9 f23129f5 f587c838 f60e8907 f803ec21'
        ),
        ('sand', 1): (
            '267a1885 3d33462f 7c46c421 9705f9d7 cfb46592 d770f01b dde103bd e9ba94ae ef92a720'
        ),
        ('olive', 0): (
            '00e93e8f 012ae842 026591ce 0514874b 05959d9e 05d32e68 05dd88f6 06009fe8 062216e3 0729c39e 090549bb 0a05f7ee '
            '0a3d546c 0afa6f72 0bdda727 0e04dd8d 11f4bc2f 13716771 139cca0e 151cc8fc 158be655 169a4e70 16fb00b8 1765f06e '
            '1a43f3ec 1ba019de 1c9d4d0d 2025cd4e 202cc73f 22df7b0e 26a073be 281da2e5 28263984 2aee4032 2bd5970f 2c930711 '
            '2da39bd5 2e12c6c8 2e72e046 2ec010a1 2f77c447 2ff246bd 315d77dc 336d63fc 346ab2c2 34cde4ca 3549d6d3 35a3b31b '
            '35dc7e2b 389f24f1 3a7adee4 3c51ae0d 3caa8c3c 3cae518f 3d36d998 41d749ca 42e3aba3 437cb8be 45c441b2 4635216a '
            '46ce4f3e 46d3dfbc 473d5a03 4784ced4 481aeff8 4974f5c8 4b596655 4d0b5927 4dfdafe1 50c32dd3 51cc6fcc 5258c32f '
            '5315b8bb 532af37d 5336dff1 54b5a1f7 553d138a 55680506 57b8e725 587dad4f 588970dd 58a8c527 5a6e0bef 5a7499fc '
            '5c44f20d 5d9e96f9 5ddba06f 5e0d37c9 5f1d3f8c 5fe32b54 60540df6 6081f424 60cae56f 63064ebb 6411b8fe 649167a0 '
            '6558e988 66a269f8 68a55f09 68c68cc1 68d51ffd 6921781c 6a9ee174 6c1c7e1f 6cb8e001 6d73dc39 6f5b6765 6f5bb2c5 '
            '709700b0 71ccbebc 738ab7cf 7786834c 7ba26e9f 7ca2d907 7d1cb2fe 7d539322 7f18f13a 7fbaf31d 81772576 81f3660a '
            '8267511a 84cdb055 856d30e8 87d5de92 8928ad5b 8969a084 8986172d 89f6d74e 8a0250e5 8a564693 8b5334fa 8cb72cf7 '
            '8cd17aee 8cdbb66a 8d01e16e 8db2ec1f 8f39af81 95e10f6f 96512a26 96989c0e 989e1063 9ab7ebb0 9b06dcc7 9b51aafa '
            '9e8e2276 a06a8ec7 a0ae6390 a21ba642 a28af543 a392aad2 a3bfa046 a4007e16 a7bf5bd2 a998c788 a9ec32d4 ad2cf597 '
            'adbccc84 b194ab9e b1c5a7e9 b4eeb972 b600fdec b6693d58 b6a07180 b80df43e b818a57d bc1b0abb bc932e98 be3959f7 '
            'bfcb04cd c0d50948 c1d10580 c1edd2fd c30eabcc c373d572 c434a299 c60f18de c6ac0410 c72dcfa1 c8f31643 c987441f '
            'c9a5c983 ce9a290e cf6fc574 cfd97f37 d04d590d d05111b0 d06a4106 d0eaefc7 d28a739f d3bf0bf6 d511dbfd d563a17f '
            'd6729393 d772c9ee d8db12f2 db4f1b9f dbf27b54 dd2c4a8d dd802001 dfc0670f dfed928c dfff4e92 e00b2a63 e175ad46 '
            'e24e4dbf e2938cf8 e2c12b10 e2d2cf62 e38b9458 e4a6c7a1 e505d906 e7130376 e722b0a5 e8735fd7 e92336be e9afa5c8 '
            'ea276c88 ea666909 ea83f9fa eae7a9df eb115f70 ed47f76a ed88e048 edd4ee2e efa0e0f0 efc46e35 efc784dd efd73d7d '
            'f088b3bc f305b195 f3310b09 f5b7ba05 f645ea35 f687cb59 f77e0335 f838fb0b fa0f20f5 fa2edc38 fa72193a fe8460bd '
            'ff5686b5'
        ),
        ('olive', 1): (
            '07791124 0e287aa7 1160e0de 16dd2fec 22f857c6 33cd5df9 447dc56f 44d9b463 6099ebe3 68bca11f 7d8f2819 7f3d0ac6 '
            '7fb3d6b3 8b47f068 8c2bb9d7 8d42a218 930e7689 99ae84fd 9d60ffbc bdf4535f be307cc6 c151e0fb c1cf447f c22ef883 '
            'd025f7c2 d3acfdd3 d6e8512d db2802ba de8f3e1f e700ed30 e91af592 ef27521a f16e2f46 fb69fbc5'
        ),
        ('brown', 0): (
            '0135cc72 031eb597 053afdb1 0715a790 086990ac 0a77b67e 0d92fbb9 0f524100 129cc1a9 1339cd54 139498a1 14c7b383 '
            '1682f3e3 17efd4ab 1ad77bbf 1beb3e7e 1ee50ae4 1fe98852 1ffa3e28 217308b3 23f46ec9 281f7b5a 285a0939 2974db7b '
            '2bb5a5eb 2cb56a00 2df8b78a 3022e53e 312faf79 31cdbf4c 372943f0 3b74b243 3cd588fd 42cc369a 494a9ea8 4d37c875 '
            '4f5d0f81 52314b39 569d65bf 572c87dd 5af9d36f 5daecf25 5e77603c 6223edff 69bb70f2 733de95d 738fdea5 73b151ed '
            '7441eeaf 77fa9034 78a10cbb 79c0d609 7a0173d0 7a02f279 7c591004 7c748983 7df63545 7ff0db99 805ff247 80eb85d4 '
            '83874fc4 8442cae8 846ab342 84fa0c1d 85a1a2e7 85f3bcc8 886d24a1 89c27481 8c9e990a 8dcdcd67 8e2ed7b6 9147aea1 '
            '924fed11 94020a8b 94ccc25d 9728d6ec a191c196 a2c14b01 a2d3b717 a53f64c2 a585d472 b4cd33a2 b4e4ace9 b7a2bdf1 '
            'b97339e4 b9faeb7a ba65372c bc31a4cf bc6d60b0 bd7d41dc c03b1383 c2209da3 c7cfe1f6 c8ebb6ac c9048040 c9d5995a '
            'ca169ce6 ccbbe9b7 d119e705 d1b7e001 d43c6a98 d4f15941 d582958a d5af01b9 d642d6f5 d6caf0b5 d9bf0229 da582b6a '
            'dc0c3dc7 dce504aa dda4ecbc e1e15c91 e4f3bc97 e663f933 e99e955c e9b2191d eb573de9 eeecf0e6 f050573f f1d12a9f '
            'f2cbe3cc f32ffdb0 f41d6ecf f65486ab f6c357a8 f7031fd4 f7356e44 fd940979'
        ),
        ('brown', 1): (
            '01bac544 0301f1fe 04f0a15f 16b42166 19551680 1a344941 27e3649f 3ab82095 40a7e2b6 41120aa3 48830ee5 48fd28c2 '
            '544509f0 7a4a7273 84b8da77 a32775a9 ab792b8c af02f195 b06268c6 b0e5c5a3 b1d7fb2f cd4d154b ce8f1119 d38e32df '
            'db8fb1d0 e903c0c3 f39c5333'
        ),
        ('deep', 0): (
            '0282bf9e b0b02d9a db6a019a'
        ),
    },
    'jason': {
        ('porcelain', 0): (
            '3782daeb 6e1ec822 98693290 afb04fa7'
        ),
        ('rose', 0): (
            '001f4c55 0055293e 012131a5 01e21c96 03564794 039b6cdf 03bd67df 03d185cb 03f2f9f0 0475890f 04a771d7 04b52f52 '
            '059e1265 06143962 07563586 0798aec7 0997c962 0a532f68 0ae014a6 0b8f8aba 0ba6de62 0c0eb8c4 0d477cfd 0d85d78a '
            '0e779a08 0e8f5666 0ed885c1 0f65ca78 1144b845 1199b365 120798b1 13c0ccc2 150485b6 15811dac 15ac4adc 160bbfd4 '
            '16b51d3f 16d4215e 170f2941 17452c9c 175e5488 1765db7d 17edc91d 185a9542 185e9bfc 19ee2373 1a649a69 1a9839b0 '
            '1b2150b1 1bbe9bc8 1c504bcc 1d3e7381 1d4eb045 1da125d9 1da1d2dc 1e65bc1a 1ea8dd3c 1eccb134 1ed45240 1ed537c7 '
            '2031ab22 208fdeb5 20f1c433 20f3f503 22cc99c9 2355638e 23791d9d 23c53c2c 24b881df 25028096 25111a5a 25d049c5 '
            '26a58072 27be7266 27dc7ca8 27e6c38b 2872d38b 28ae8cd0 29731a48 29c706dc 2a5b24a6 2ae0a04a 2ba0d962 2c065793 '
            '2f4990e1 2feab1f8 303c9d94 306e9f18 30a41ae7 314d2bb7 31e2d0c7 3280128c 32bb4e05 32e80598 32f923dd 33968ce0 '
            '33beed41 3442b38c 34e2fd92 3509c862 36e55ab3 3705795a 385ecfb4 388f2e62 38b2cc04 392ac465 3930869f 393d1760 '
            '39a585a5 39b44324 3a415687 3b4e7c4a 3d588029 3da2ff2d 3dcfe5fa 3e1015ee 3e3dee0b 3f678a7c 3f68747e 40a7bd00 '
            '40afe67d 40f00266 41496acf 4159ea9d 418b7af6 41c357a5 41e57eb5 422e53d5 42981428 42d4ab08 435b7757 4385a741 '
            '439b97e5 43bf9827 43ca89c6 442c6072 4615541a 461ad456 4631e2c1 464efc3b 46a541d2 478bd616 478c3bb1 479e9daf '
            '47bb6406 47ce222e 47cfa264 4824c846 494534fe 4a1bff33 4a812159 4b04c79d 4b411b34 4b83f3df 4bc4fc16 4bdaabf3 '
            '4be46571 4c78aa5b 4c928409 4d14de67 4d6d86f7 4dc6355f 4e57362a 4eabd374 4ecf4b3c 4f37a3d4 4f547cf3 4fe66f88 '
            '4fe8d9de 4ff20872 501bd7f9 50eb512d 525a9826 52914b09 52aef4d6 5350c7fc 53557ac9 53a47065 54a3024b 5528101b '
            '55dcaa9e 5671260b 56ab6bfd 56bd5c67 57715380 57d3abd7 584b7886 590d9065 596467d2 59bbc394 5a4101dc 5a9820b2 '
            '5a9a6b56 5aaa6df3 5b51d4fe 5bb98ba2 5c3d05bd 5cf6edff 5e157a07 60462668 60ac7e73 60c2a4ec 60dbb5d1 6113cbf7 '
            '614bd2bf 6179d424 62532e73 640dca5b 642229d0 6493c5d0 64a734c2 65196a18 657e8e8e 65e9f509 65f9d9fa 6662ec94 '
            '6696c709 6723bd69 67695de0 67828f7e 67e3b908 6866ee5b 693adc76 6970168b 6b9c342a 6bc6254d 6cc1d023 6d80e58c '
            '6e1818f0 6e481ca9 6ebbc831 6efa3b3e 6ff12a2f 70d7d151 70f33458 71070543 71bdcd48 71dcaedb 73672eca 73c47ddf '
            '73ceaa26 73ddd848 7409f59d 744924e7 745b349f 74af472b 75352ae3 7599db27 75b9e845 7663f7f3 76d5048e 7777b1b0 '
            '777ea072 7817e0c3 7874fcc5 793f225c 79640cb6 7a91a505 7b236262 7b81d4d6 7b9536f9 7cefd6ff 7cf9167c 7d1ac02d '
            '7da4ca57 7dc19250 7de5b05b 7e188500 7e61f96c 7e86de08 7fe5a089 802706a4 80668bf8 8074d529 80aa8b04 8236f79f '
            '826ad844 828bc7a0 839dcc71 83bcfe34 8450d524 84b40627 853b69ce 8553e16c 85bd06e6 85c15778 85f23d6b 86bc17ad '
            '88312ffe 891ca488 89c98e03 8a1f0115 8aca1ed4 8bfef559 8c5ac897 8e2b2c4e 8edab975 8f22ded9 902295de 91a6fc50 '
            '91cc4c57 93e9e5af 94311310 943d4be5 94acaf09 94caf7b6 95edbed2 9616fbf8 96425f52 967e8d0a 977af418 979b619b '
            '97e78eec 97ef7dc3 98b3cf5a 98c14c95 99596691 99ea202b 9a24cecd 9a40d466 9a788b87 9ae219a7 9bf90519 9c1660eb '
            '9c859cfd 9cee6be8 9e1b689e 9e1fa62f 9e269458 9ede70da 9edfc41f 9f9b38f9 a1b7019e a2492353 a30deabf a331e341 '
            'a476309b a53da83f a5695713 a63b0308 a6847ac6 a6b558a3 a6d500af a6fd0f16 a737b6f9 a74545cc a8febe14 a91a111d '
            'a93634fd ac1476e0 aca9019c acd439b5 acfbfd2a ade5fde8 aedc577b af451e9a afe94d6a affe2bd3 b04f60aa b0683ea2 '
            'b089ee66 b1712fea b1b9cef4 b1cdbba6 b20e3958 b2bc92b8 b2fe2b6e b4e5108c b50ef77d b577956a b5892114 b685de0d '
            'b69c587d b708348e b7514ceb b7535635 b86d7b0f b895c0e2 b9894c9a b9a72118 bb24f2d5 bbee7757 bbff7edd bc201cfb '
            'bc5bb0be bce7b97e bce91c42 bde96725 be1a5d9f be7bbd07 be8f546a bf4b2090 bf5ebac0 bf91c72a c078e97b c17f02fe '
            'c1c84855 c246b37f c3931492 c39c3ae4 c47ea238 c4afa5a3 c54d178f c6d86deb c6f9fc86 c74443a2 c8e2b1f1 c93f5e68 '
            'c95bf6a9 c98dae8b c9c4240e ca1adfa4 ca89d29c cb40ddf7 cbb1a76e cc200a1a ccb09dd4 ccc2faf0 cd0b4e2d cdb41065 '
            'ced48c18 cfa7d3c1 cfd30e04 d0262cd8 d04f4e29 d0b98dbc d15eeac4 d164ccba d181e0bb d19b7f78 d22d7414 d25089f9 '
            'd28aab6a d2a68d38 d33b92ad d34f41b0 d3bb1f53 d544a388 d583451a d5a3762f d6234f78 d6567005 d725da61 d767a7f2 '
            'd7a072a4 d7bbd08b d8bc2837 d8c087d4 d9282c1f d93c091b d93cc953 d97ce19e d9dc5a4d da36d235 daf55856 db9fed5f '
            'dbb6b09a dbc3b8b0 dc5a991d ded2897c ded6da4f e04aafd6 e0846c77 e098cf83 e0b96fd0 e0b9b3fa e1a9d5e2 e25c105e '
            'e47c1549 e47fa23f e4ff00df e60efa19 e615f50e e61c5c51 e6cad0ca e729c590 e746af92 e811edeb e82d9173 e85acb2e '
            'e9446582 e9fb0c69 ea610af1 eb15928a eb22f924 eb65fc72 eba6957e ecae4d3d ecdb2fed ed623f3a ef5a47be ef931006 '
            'efa924d9 f03452ef f04f7a46 f0a396e8 f1c1e253 f2b9b1c4 f349db2e f3ca3e06 f4390d09 f55e2a81 f5ba0133 f666f140 '
            'f678e30a f67c8f76 f8e40c8d f986de5b f9e12969 fabfeae7 fac60816 fb539426 fcc1bdc2 fd2ec4a1 fd334620 fda1031a '
            'fe28ca9f fe7e5793 feb6742b feeaa2c5 ff53c07f ff8046b5'
        ),
        ('rose', 1): (
            '00b4dfb2 023fc942 04bbad33 071c0a34 09eaf21e 0bd60caa 12bb7412 15aaeb59 17222d33 179a3086 18dfadbb 1985be34 '
            '1b0fc75e 1b41eb52 1de68fad 1f255ee2 25658d3b 28841f80 29e858b2 2a2fd372 2b1c9185 2bd1e8e2 2c3c7dfd 2ee652ca '
            '2fa0b321 358217b7 381bae28 3a9b4d28 3e10a16b 45b0b053 500177f4 506ae17d 55d3910e 587fd946 5923b6be 5966f53d '
            '5b5eadeb 6058e280 60eee6fd 6193fe73 62b55301 63471f92 6c05f2ed 6c0cbd80 6f489a5c 7002206f 74540347 7849a99d '
            '83027178 848daae9 8bd0860f 907717d6 910aa455 91321e08 93d2aee3 940d2c94 9585841a 99c274da 9a143151 9a255a54 '
            '9b3d442b 9e6fd38f 9f39b2f8 9f5ad98b a521c5c8 ad9049b9 aec1f723 b8d67360 bc797290 c156f03c c6bf6c23 c86c74a7 '
            'cf0bb7ed d4963703 d5540964 d820ef1a df8ba394 e83b20b1 e90b86e6 eaa6cc34 eb5c8231 ed5d8303 ee9a2bd0 eefce2dc '
            'f21aa3f6 f5821089 f8f178da fccf900a fe633659 ff744e0f'
        ),
        ('sand', 0): (
            '014d4878 087b37b4 0c72bc15 0ce4a04c 10c5555f 17101181 1c538b8c 1f77f495 227778c3 23a2cdc8 2f192801 312e98b0 '
            '3204765f 3357ad1d 33bb8949 35ef4b7f 360b85be 37a6df24 37acc906 3c77776a 40070ff4 41c99236 43f5fe75 46c08bfc '
            '4724dab7 487b7097 49e8e6be 57e3bfa9 5eb15a80 60a30580 637457bc 69fd3a0a 6d05fd34 7832e457 7c22513b 8055dc03 '
            '844ad257 8b575635 9d89f376 a273656b a8733d8d b2da2c24 b4072ded b41a1f5e b5aa2381 bc52d5a3 c1ad0f0c c1c4bab3 '
            'c39b72d7 c4320da2 ca9d1616 caaf1d6d cd0d30d2 d12d494f d1e7fcc5 d2e3b681 d8e6b2a9 dad3d8d0 dd8d72da dfb9d1f4 '
            'e36eedd2 ec07a957 ec2ce913 ed00504b ee1783a3 ef5695bc f6978030 f72f8195 ff55261e ffd2c3e1'
        ),
        ('sand', 1): (
            '00363b81 4c83d41b 6bb7365f 7dfd5aeb 91653022 a9562f6d c6ab977a'
        ),
        ('olive', 0): (
            '02776ac8 029f2310 03601320 0368da1d 0418b8f3 04bd94b2 07eb9f7b 097845b9 0abe5b03 0ac053d7 0be75770 0bf4b2dd '
            '0d87eb1b 0e70ece6 0f03d2a3 0f35529b 0fef9444 1084cf7c 1206522b 13867767 149ff71c 155e8be2 16346276 18ad227b '
            '18e5e03e 1aff8075 1beb057a 1cb3c7b0 1cf58b19 1e44e1b6 1f7379f5 1fc98f9e 21007871 240700ee 24b69b4e 24e85ddc '
            '26825a62 2698c998 293e1aca 2adfde0e 2b20f54e 2c4e65fa 2d5c1457 2d75ffbd 2d8b359a 2d912598 2f89bfb1 329ca067 '
            '33c2847e 33f79da7 352810e2 35d41936 36f59f1e 3738213c 38bd05c9 3abb7393 3cbf9915 3d2e9b79 3db62931 3ebad6e1 '
            '3efd90cb 40b2fafb 40cd21b1 424c2cc2 43a1b1ff 43ebc7e4 444c127a 45f3370b 46083fcc 49151046 4a8fa3c8 4d673a3d '
            '4e013586 50450bc6 5138ebcb 51481f61 5183e9e8 51f410b4 536226be 53d0b072 570678ea 571b102c 576c959d 57856f4b '
            '5e8d8cfc 603250ea 6169252e 6303a741 63c4b20b 6427a2f5 6490491a 66935eda 682ee7f0 694b8709 6ae0611b 6b1ffa92 '
            '6b2b3e96 6b73e0c1 6d0d3188 6ee26d93 704c1c80 716e39d5 71b44b27 71d07326 725e8230 728fedf0 73630359 7367f755 '
            '746f8724 7566844b 76630c60 76685e5e 76f74127 77b511e7 78b422ab 797f2a41 798ce1ae 7a60201a 7c1f4f60 7e049241 '
            '7e6891e7 7fdbecaf 83aaf421 84da0e53 84fa04d5 86ba1468 87408db8 8766e96e 877dac6e 87d12363 88989292 88b4317a '
            '8a15b626 8a3ec020 8bb9e124 8c44959f 8c452a3d 8cb75b7c 8d415763 8d6abdae 8dc931bb 8e7e686f 90cd6706 91ae8ff7 '
            '9378c1b5 93b80142 93f04161 93fdace0 9422fb2b 949445c5 95ad18ee 967657a4 96f75bdb 98870b01 99eb6fd5 9a4c31b2 '
            '9a71d5dc 9ab475f0 9af6d5ff 9d1173c0 9d29062e 9d8f7179 9e0eb67d a18a0304 a23d9676 a310f0d9 a31af1d1 a4ed4d03 '
            'a5788fe7 a9b66488 ab07573f ab4e08be ac2fd893 ace76cbb ad1cfa84 ae329d83 afd6c90c b26c5af4 b3050aff b307ff71 '
            'b30c3a39 b39565da b547ed5a b619b942 b61b7638 b62fae31 b6a9e4d2 b6d13df9 b7006f2b b71f58bf b921896b ba4f4f43 '
            'baad277c baef441e bdac003c beb28e78 bf7ae9bb c07b9a36 c2063552 c475d7f1 c4e6cf38 c52af118 c6057b22 c6dceb08 '
            'c6ffd2a8 c73c3fb7 c8e053be cb1d9284 cb9b97c8 cd27ed8b cf817890 cfc08679 d00b99ae d026b7d1 d0d34dce d0fde79f '
            'd19c3c10 d2f970d2 d3433627 d3528f51 d417d5ed d7eb3204 d835674a dc7e1302 dcb1fab8 dd685254 ddc36354 de8c86c0 '
            'de97833d df099553 df5f5796 df641782 dfb0ea5d e018d144 e24ab1b9 e270794d e2cebd81 e3368d4f e449430f e45e41dd '
            'e54cf99a e74748ed e8012125 e8f3995d eb7d87fb ebf43024 ec7dc248 ed8f2d6a edfbd8fa efb7c88c f00b0543 f056f6e4 '
            'f3120f5a f3f07db2 f4c2be5a f5e88365 f61a2bd6 f7cd3555 f93c4b32 fc4b523b fe43d4c3 fefa7ce8'
        ),
        ('olive', 1): (
            '02eb96fc 071fde68 0befee4a 0e2d989a 117cf99e 14a0ba66 14b11625 1a6c2469 22b34b1f 24adb61e 28b5c0fc 2a6f151c '
            '32b8ffdc 3749fac9 39d860bc 3f147080 414053b2 45f3d826 4c998804 4cf34522 4e011d0a 5007461f 51afebc3 52cdf6cd '
            '541acd02 55793ae8 5735a2b2 6020b153 67cc2219 6970ce12 70609ba5 7d5f3924 8071869a 87dc48e7 88d2e1d4 8aa52ef0 '
            '96bd5271 9880eb09 9c9cc307 ad0573b3 ade7ba8d ae64a421 b84aa372 c38734ab c634864d c80c0178 c8227c97 d01fd111 '
            'e027c81d e0abe94f f21d8b68 f4d24269 f5ed650c fc4e9eb3 ff6ba604 ffd5aae4'
        ),
        ('brown', 0): (
            '00fac923 023b0260 023d5574 02cbf18c 0595e3cb 06bfc147 0760c579 083836e0 0932036a 0982da00 09f214a3 0e94f9b3 '
            '0f3fe5ad 11c10df4 13f4991a 159e61f4 15a28867 15a3d4ed 1709c930 18eac247 1b4cda3d 1cdd9843 1da73a72 1f0302e8 '
            '1f42d260 1fb92c4e 20ba1bfe 22b93d07 22c75f1e 23b05efa 280efc39 2988d8ba 2991d07a 2b0f79c2 2c61c8b7 3403b3bb '
            '36a40de7 371c3d07 39df7ed5 3a0a5640 3ab65c69 3b9fd3d4 3d90e6d6 3e136c1a 3ef8932a 3f9254d3 3faa1978 41c2054c '
            '443db09c 44920d9f 46bd5fa0 47d29386 47fc6399 4810d1a2 4849a0e0 48642dba 48924fce 4bb55423 4c75985f 4d30e9d3 '
            '4d4b772b 4f6dece4 507d99b2 54537f10 546342ea 550bfc3d 5510c9db 57067cb1 583cebd5 58da3599 5a35aa86 5c198143 '
            '5db7d92c 5f084a70 5f9ccf86 612f5d6b 624468db 63cd0f65 64c75da6 66109e37 6893b1b5 68977bf3 68ffbc27 6964714f '
            '6a98c1cb 6b6445d2 6cc6767e 6cffb43f 6d7e02db 6ec8620b 6ed803a4 6f74f9f6 700b7dd3 7177b505 754f90f1 763a0b0c '
            '76f811b1 78a5c531 7922e14f 7962f239 7c72ceda 7d2875d1 7ef34c8e 8032db6b 81a00c71 841c1b4e 85a746a9 86d8174c '
            '8750e496 87c7953a 898a848b 8ab0161d 8ccac45d 8ea06797 90e62fb8 92adf3c5 93a045c6 96991c3b 96c5b946 96e741dc '
            '96ea42d9 979b1ebe 9c422629 9c52f35f 9d62bd95 9e411273 9fabbaad 9fe32c5f a3709beb a3bdcba6 a41b65bd a532970e '
            'a5714b9f a8b6e672 ab3394bf ac975a48 ac98f999 acc56d44 af98b2d7 b0b00e5b b1c6df4d b295cef9 b427eaad b650134e '
            'b670051a b6edf0a3 b6f9328d baefa6df bc4878cb beb70586 c05dadb6 c1efe2d4 c3012669 c3bdcc97 c83bab95 c84b9bbb '
            'c9ad99d0 cbf5d97a cc765c28 d0b8222c d23f954d d3167a24 d3af4de6 d5402902 d61ab759 da4e3fcb dd926181 dec61a16 '
            'e0d4ee55 e490a6cc e5c721bb e63be4a9 e7b83b26 eb9b8fa7 ed4a3044 eddbb642 edec47ff ee7a1e9f ef4756d2 ef7e1c1b '
            'f152bf3b f29de3ac f4181c4f f5949495 f9652b3a f9b73482 fb6fe1e9 fd081718 fe4b5038'
        ),
        ('brown', 1): (
            '03db861d 05086be4 0bb0ff21 1e8866b7 3d7a6144 4779bf7c 51a4f7e3 5c84f362 6b56ffaa 71653e14 734d41e4 7a953c7e '
            '7e6d3ec2 8bbf21b1 9f7a2a40 a422eb1d c63877bc c6e6cc29 d3a5eaa7 f91f9b3d f93dfcb1 fc78ed6d'
        ),
        ('deep', 0): (
            '1a489c59 2fcec765 34dd581e 36dd586a 63fbb65a 7ac2e6bd 8c890a49 912c0480 9f2aa07d c57401ae d6aea423 dc1f4f5d '
            'e9963dd9 ea88ec30 fb7f05c4'
        ),
    },
}
